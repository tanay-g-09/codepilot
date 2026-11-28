"""
Unit tests for the small building blocks: encryption, webhook signatures, JWTs,
risk scoring, and cleaning of AI output. No database or network needed.
"""

import hashlib
import hmac

import pytest
from httpx import ASGITransport, AsyncClient
from jose import JWTError

from app.services.ai.gemini_client import GeminiReviewEngine, review_to_findings
from app.services.analyzer.aggregator import aggregate, compute_risk_score
from app.utils.crypto import decrypt_token, encrypt_token, verify_github_signature
from app.utils.jwt import create_access_token, decode_token

# ── Encryption ────────────────────────────────────────────────────────────────

def test_encrypt_decrypt_roundtrip():
    secret = "gho_exampleGitHubToken123"
    encrypted = encrypt_token(secret)
    assert encrypted != secret
    assert decrypt_token(encrypted) == secret


def test_encryption_is_randomised():
    # A fresh random nonce means the same text never encrypts to the same output.
    assert encrypt_token("same") != encrypt_token("same")


# ── Webhook signature ─────────────────────────────────────────────────────────

def _sign(body: bytes, secret: str) -> str:
    return "sha256=" + hmac.new(secret.encode(), body, hashlib.sha256).hexdigest()


def test_valid_signature_accepted():
    body = b'{"hello": "world"}'
    assert verify_github_signature(body, _sign(body, "s3cret"), "s3cret")


def test_wrong_secret_rejected():
    body = b'{"hello": "world"}'
    assert not verify_github_signature(body, _sign(body, "other"), "s3cret")


def test_tampered_body_rejected():
    signature = _sign(b"original", "s3cret")
    assert not verify_github_signature(b"tampered", signature, "s3cret")


@pytest.mark.parametrize("header", ["", "md5=abc", "sha256"])
def test_malformed_signature_rejected(header):
    assert not verify_github_signature(b"x", header, "s3cret")


# ── JWT ───────────────────────────────────────────────────────────────────────

def test_jwt_roundtrip():
    token = create_access_token({"sub": "user-123"})
    payload = decode_token(token)
    assert payload["sub"] == "user-123"
    assert payload["type"] == "access"


def test_garbage_jwt_rejected():
    with pytest.raises(JWTError):
        decode_token("not.a.token")


# ── Risk score ────────────────────────────────────────────────────────────────

def test_clean_small_pr_is_low_risk():
    assert compute_risk_score(20, True, 0, 0, "low") == 0


def test_risk_score_is_capped_at_100():
    assert compute_risk_score(5000, False, 10, 10, "critical") == 100


def test_missing_tests_adds_risk():
    with_tests = compute_risk_score(50, True, 0, 0, "low")
    without_tests = compute_risk_score(50, False, 0, 0, "low")
    assert without_tests - with_tests == 20


def test_aggregate_counts_severities():
    rule = [{"category": "security", "severity": "critical", "message": "x"}]
    ai = [{"category": "code_smell", "severity": "info", "message": "y"}]
    result = aggregate(rule, [], ai, total_lines_changed=10, additions=8, deletions=2)
    assert result.summary_stats["critical"] == 1
    assert result.summary_stats["info"] == 1
    assert len(result.findings) == 2


# ── AI output cleaning (the model's output is never trusted) ──────────────────

def _engine() -> GeminiReviewEngine:
    return GeminiReviewEngine(api_key="")  # empty key -> no SDK/network used


def test_engine_without_key_returns_unavailable():
    review = _engine().review_pr("t", None, "diff", 1, 1, 1)
    assert "unavailable" in review["summary"].lower()
    assert review["suggestions"] == []


def test_parse_strips_markdown_fences():
    raw = '```json\n{"summary": "ok", "risk_level": "high", "suggestions": []}\n```'
    review = _engine()._parse_response(raw)
    assert review["summary"] == "ok"
    assert review["risk_level"] == "high"


def test_parse_invalid_json_falls_back():
    review = _engine()._parse_response("this is not json")
    assert "unavailable" in review["summary"].lower()


def test_bad_severity_and_risk_are_sanitised():
    raw = (
        '{"summary": "s", "risk_level": "SUPER-BAD", "suggestions": ['
        '{"file": "a.py", "line": "NaN", "message": "m", "severity": "catastrophic"}]}'
    )
    review = _engine()._parse_response(raw)
    assert review["risk_level"] == "low"
    assert review["suggestions"][0]["severity"] == "warning"
    assert review["suggestions"][0]["line"] is None


def test_review_to_findings_maps_all_sections():
    review = {
        "suggestions": [{"file": "a.py", "line": 3, "message": "m", "suggestion": "fix", "severity": "error"}],
        "security_concerns": ["SQL injection risk"],
        "refactoring_opportunities": ["extract helper"],
    }
    findings = review_to_findings(review)
    assert {f["category"] for f in findings} == {"code_smell", "security"}
    assert all(f["tool"] == "gemini" for f in findings)
    assert len(findings) == 3


# ── Webhook endpoint (rejects bad requests before touching the database) ──────

async def test_webhook_rejects_missing_signature():
    from app.main import app

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/v1/webhooks/github", json={"zen": "hi"})
    assert response.status_code == 401


async def test_webhook_acknowledges_ping_with_valid_signature():
    from app.main import app

    body = b'{"zen": "Keep it logically awesome."}'
    headers = {
        "X-Hub-Signature-256": _sign(body, "test_webhook_secret"),
        "X-GitHub-Event": "ping",
        "Content-Type": "application/json",
    }
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/v1/webhooks/github", content=body, headers=headers)
    assert response.status_code == 200
    assert "acknowledged" in response.json()["message"]


async def test_health_endpoint():
    from app.main import app

    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/health")
    assert response.json()["status"] == "ok"
