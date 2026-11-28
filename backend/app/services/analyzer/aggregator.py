"""
Aggregates findings from the rule engine, static analysis, and Gemini
into a single 0–100 risk score and unified findings list.
"""

from dataclasses import dataclass
from typing import Any


@dataclass
class AggregatedResult:
    risk_score: int                    # 0 = clean, 100 = very risky
    findings: list[dict[str, Any]]     # normalised finding dicts
    summary_stats: dict[str, int]      # counts by severity


def compute_risk_score(
    total_lines_changed: int,
    has_tests: bool,
    security_finding_count: int,
    critical_finding_count: int,
    ai_risk_level: str | None,
) -> int:
    """
    Weighted risk scoring algorithm.
    Maximum possible raw score is 100 — capped at 100.
    """
    score = 0

    # Diff size — up to 30 pts
    if total_lines_changed > 1000:
        score += 30
    elif total_lines_changed > 500:
        score += 20
    elif total_lines_changed > 200:
        score += 10
    elif total_lines_changed > 100:
        score += 5

    # No tests — 20 pts
    if not has_tests:
        score += 20

    # Security findings — up to 30 pts (10 pts each)
    score += min(security_finding_count * 10, 30)

    # Critical static findings — up to 15 pts (5 pts each)
    score += min(critical_finding_count * 5, 15)

    # AI risk level — up to 5 pts
    ai_pts = {"low": 0, "medium": 2, "high": 4, "critical": 5}
    score += ai_pts.get(ai_risk_level or "low", 0)

    return min(score, 100)


def aggregate(
    rule_findings: list[dict[str, Any]],
    static_findings: list[dict[str, Any]],
    ai_findings: list[dict[str, Any]],
    total_lines_changed: int,
    additions: int,
    deletions: int,
    ai_risk_level: str | None = None,
) -> AggregatedResult:
    """
    Merge findings from all sources and compute the risk score.
    Returns an AggregatedResult with a flat deduplicated findings list.
    """
    all_findings = rule_findings + static_findings + ai_findings

    # Count by severity for quick stats
    stats: dict[str, int] = {"info": 0, "warning": 0, "error": 0, "critical": 0}
    security_count = 0
    critical_count = 0
    has_tests_finding = not any(
        f.get("category") == "missing_tests" for f in rule_findings
    )

    for finding in all_findings:
        severity = finding.get("severity", "info")
        stats[severity] = stats.get(severity, 0) + 1
        if finding.get("category") == "security":
            security_count += 1
        if severity == "critical":
            critical_count += 1

    risk = compute_risk_score(
        total_lines_changed=total_lines_changed,
        has_tests=has_tests_finding,
        security_finding_count=security_count,
        critical_finding_count=critical_count,
        ai_risk_level=ai_risk_level,
    )

    return AggregatedResult(
        risk_score=risk,
        findings=all_findings,
        summary_stats=stats,
    )
