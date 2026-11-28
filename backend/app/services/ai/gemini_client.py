"""
Gemini AI review engine.

Sends a structured prompt (the PR diff + metadata) to Gemini using the
`google-genai` SDK and parses the JSON answer into a plain dict.

Design notes for beginners:
  * We NEVER trust the model's output. Everything it returns is validated and
    cleaned (`_clean_review`, `review_to_findings`) before it touches the database,
    because the database has CHECK constraints (e.g. severity must be one of 4 values).
  * If the API key is missing or Gemini fails, we return a harmless "AI unavailable"
    result so the rest of the analysis (rule engine, risk score) still works.
"""

import json
import logging
import re
from typing import Any

from app.config import get_settings
from app.services.analyzer.diff_parser import truncate_diff

logger = logging.getLogger(__name__)

_MAX_DIFF_LINES = 400  # Truncate big diffs before sending (cost + context limits)

VALID_SEVERITIES = {"info", "warning", "error", "critical"}
VALID_RISK_LEVELS = {"low", "medium", "high", "critical"}

REVIEW_PROMPT_TEMPLATE = """\
You are a senior software engineer performing a thorough code review.
Analyze the following pull request diff and respond ONLY with valid JSON.

PR Title: {title}
PR Description: {body}
Changed files: {changed_files} (+{additions} -{deletions} lines)

Diff:
{diff}

Respond with exactly this JSON structure:
{{
  "summary": "2-3 sentence plain English summary of what this PR does",
  "risk_level": "low|medium|high|critical",
  "suggestions": [
    {{
      "file": "path/to/file",
      "line": 42,
      "message": "What the issue is",
      "suggestion": "How to fix it",
      "severity": "info|warning|error|critical"
    }}
  ],
  "refactoring_opportunities": ["describe opportunity 1"],
  "security_concerns": ["describe concern 1"],
  "positive_notes": ["describe something done well"]
}}
"""


class GeminiReviewEngine:
    """Calls Gemini to generate an AI-powered code review."""

    def __init__(self, api_key: str | None = None, model: str | None = None) -> None:
        settings = get_settings()
        self._api_key = settings.gemini_api_key if api_key is None else api_key
        self._model_name = model or settings.gemini_model
        self._client = None

        if not self._api_key:
            logger.warning("GEMINI_API_KEY not set — AI review will be skipped.")
            return

        # Imported lazily so the rest of the app (and the unit tests) work even
        # if the SDK is not installed.
        from google import genai

        self._client = genai.Client(api_key=self._api_key)

    # ── Public API ────────────────────────────────────────────────────────────

    def review_pr(
        self,
        title: str,
        body: str | None,
        diff: str,
        additions: int,
        deletions: int,
        changed_files: int,
    ) -> dict[str, Any]:
        """Return a cleaned review dict. Never raises — falls back to an empty review."""
        if self._client is None:
            return self._empty_result("Gemini API key not configured.")

        truncated_diff, was_truncated = truncate_diff(diff, max_lines=_MAX_DIFF_LINES)
        if was_truncated:
            logger.info("Diff truncated to %d changed lines for Gemini.", _MAX_DIFF_LINES)

        prompt = REVIEW_PROMPT_TEMPLATE.format(
            title=title,
            body=body or "(no description provided)",
            changed_files=changed_files,
            additions=additions,
            deletions=deletions,
            diff=truncated_diff,
        )

        try:
            from google.genai import types

            response = self._client.models.generate_content(
                model=self._model_name,
                contents=prompt,
                config=types.GenerateContentConfig(
                    temperature=0.1,  # low = more consistent reviews
                    max_output_tokens=8192,
                    response_mime_type="application/json",
                ),
            )
            return self._parse_response(response.text or "")
        except Exception as exc:  # noqa: BLE001 — AI failures must not break analysis
            logger.error("Gemini API call failed: %s", exc)
            return self._empty_result(f"{type(exc).__name__}: {exc}")

    # ── Parsing / cleaning ────────────────────────────────────────────────────

    def _parse_response(self, raw: str) -> dict[str, Any]:
        """Strip markdown fences (if any) and parse JSON from the model output."""
        cleaned = re.sub(r"```(?:json)?\n?", "", raw).strip()
        try:
            data = json.loads(cleaned)
        except json.JSONDecodeError as exc:
            logger.error("Failed to parse Gemini JSON: %s | raw: %s", exc, raw[:300])
            return self._empty_result("Could not parse the AI response.")
        if not isinstance(data, dict):
            return self._empty_result("AI response was not a JSON object.")
        return _clean_review(data)

    @staticmethod
    def _empty_result(reason: str) -> dict[str, Any]:
        return {
            "summary": f"AI review unavailable: {reason}",
            "risk_level": "low",
            "suggestions": [],
            "refactoring_opportunities": [],
            "security_concerns": [],
            "positive_notes": [],
        }


def _as_str_list(value: Any) -> list[str]:
    if not isinstance(value, list):
        return []
    return [str(v)[:1000] for v in value if v]


def _clean_review(data: dict[str, Any]) -> dict[str, Any]:
    """Force the model output into the exact shape the rest of the app expects."""
    risk = str(data.get("risk_level", "low")).lower()
    if risk not in VALID_RISK_LEVELS:
        risk = "low"

    suggestions: list[dict[str, Any]] = []
    raw_suggestions = data.get("suggestions")
    for s in raw_suggestions if isinstance(raw_suggestions, list) else []:
        if not isinstance(s, dict) or not s.get("message"):
            continue
        severity = str(s.get("severity", "warning")).lower()
        line = s.get("line")
        suggestions.append(
            {
                "file": str(s["file"]) if s.get("file") else None,
                "line": line if isinstance(line, int) else None,
                "message": str(s["message"])[:2000],
                "suggestion": str(s.get("suggestion") or "")[:2000],
                "severity": severity if severity in VALID_SEVERITIES else "warning",
            }
        )

    return {
        "summary": str(data.get("summary", ""))[:2000],
        "risk_level": risk,
        "suggestions": suggestions,
        "refactoring_opportunities": _as_str_list(data.get("refactoring_opportunities")),
        "security_concerns": _as_str_list(data.get("security_concerns")),
        "positive_notes": _as_str_list(data.get("positive_notes")),
    }


def review_to_findings(review: dict[str, Any]) -> list[dict[str, Any]]:
    """Convert a cleaned review into Finding-shaped dicts for the database."""
    findings: list[dict[str, Any]] = []
    for s in review.get("suggestions", []):
        findings.append(
            {
                "category": "code_smell",
                "severity": s["severity"],
                "file_path": s.get("file"),
                "line_number": s.get("line"),
                "message": s["message"],
                "suggestion": s.get("suggestion") or None,
                "tool": "gemini",
            }
        )
    for concern in review.get("security_concerns", []):
        findings.append(
            {
                "category": "security",
                "severity": "error",
                "file_path": None,
                "line_number": None,
                "message": concern,
                "suggestion": None,
                "tool": "gemini",
            }
        )
    for idea in review.get("refactoring_opportunities", []):
        findings.append(
            {
                "category": "code_smell",
                "severity": "info",
                "file_path": None,
                "line_number": None,
                "message": idea,
                "suggestion": None,
                "tool": "gemini",
            }
        )
    return findings
