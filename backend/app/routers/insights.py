"""
Insights router.
Returns repository health trends, weekly digests, and contributor metrics.
"""

import logging
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.middleware.auth_middleware import CurrentUser
from app.models.pr_models import Finding, PRAnalysis, PullRequest, RepoHealthScore
from app.models.repository import Repository

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/repos", tags=["insights"])


# ── Schemas ───────────────────────────────────────────────────────────────────

class WeeklyDigest(BaseModel):
    week_start: str
    total_prs: int
    analyzed_prs: int
    avg_risk_score: float | None
    critical_findings: int
    security_findings: int
    top_authors: list[dict]


class ContributorStat(BaseModel):
    author_login: str
    pr_count: int
    avg_risk_score: float | None
    total_findings: int


class TrendPoint(BaseModel):
    date: str
    overall_score: float
    avg_pr_risk: float | None
    pr_frequency: float | None


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("/{repo_id}/insights/trends", response_model=list[TrendPoint])
async def get_health_trends(
    repo_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
    days: int = 30,
) -> list[TrendPoint]:
    """Return health score trend data for the last N days."""
    repo = await _get_repo_or_404(repo_id, current_user.id, db)

    since = datetime.now(timezone.utc) - timedelta(days=days)
    result = await db.execute(
        select(RepoHealthScore)
        .where(
            RepoHealthScore.repo_id == repo.id,
            RepoHealthScore.calculated_at >= since,
        )
        .order_by(RepoHealthScore.calculated_at.asc())
    )
    scores = result.scalars().all()

    return [
        TrendPoint(
            date=s.calculated_at.isoformat(),
            overall_score=s.overall_score,
            avg_pr_risk=s.avg_pr_risk,
            pr_frequency=s.pr_frequency,
        )
        for s in scores
    ]


@router.get("/{repo_id}/insights/weekly", response_model=WeeklyDigest)
async def get_weekly_digest(
    repo_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> WeeklyDigest:
    """Return a digest of the last 7 days of activity."""
    repo = await _get_repo_or_404(repo_id, current_user.id, db)
    since = datetime.now(timezone.utc) - timedelta(days=7)

    # PRs in the last week
    pr_result = await db.execute(
        select(PullRequest).where(
            PullRequest.repo_id == repo.id,
            PullRequest.pr_created_at >= since,
        )
    )
    prs = pr_result.scalars().all()
    pr_ids = [pr.id for pr in prs]

    # Analyses for those PRs
    analyses: list[PRAnalysis] = []
    if pr_ids:
        analyses_result = await db.execute(
            select(PRAnalysis).where(
                PRAnalysis.pr_id.in_(pr_ids),
                PRAnalysis.status == "completed",
            )
        )
        analyses = analyses_result.scalars().all()

    analysis_ids = [a.id for a in analyses]

    # Count critical and security findings
    critical_count = 0
    security_count = 0
    if analysis_ids:
        crit_result = await db.execute(
            select(func.count(Finding.id)).where(
                Finding.analysis_id.in_(analysis_ids),
                Finding.severity == "critical",
            )
        )
        critical_count = crit_result.scalar() or 0

        sec_result = await db.execute(
            select(func.count(Finding.id)).where(
                Finding.analysis_id.in_(analysis_ids),
                Finding.category == "security",
            )
        )
        security_count = sec_result.scalar() or 0

    avg_risk = None
    risk_scores = [a.risk_score for a in analyses if a.risk_score is not None]
    if risk_scores:
        avg_risk = round(sum(risk_scores) / len(risk_scores), 1)

    # Top authors by PR count
    author_counts: dict[str, int] = {}
    for pr in prs:
        author_counts[pr.author_login] = author_counts.get(pr.author_login, 0) + 1
    top_authors = [
        {"login": login, "pr_count": count}
        for login, count in sorted(author_counts.items(), key=lambda x: -x[1])[:5]
    ]

    return WeeklyDigest(
        week_start=since.isoformat(),
        total_prs=len(prs),
        analyzed_prs=len(analyses),
        avg_risk_score=avg_risk,
        critical_findings=critical_count,
        security_findings=security_count,
        top_authors=top_authors,
    )


@router.get("/{repo_id}/insights/contributors", response_model=list[ContributorStat])
async def get_contributor_stats(
    repo_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
    days: int = 30,
) -> list[ContributorStat]:
    """Per-author PR and findings statistics for the last N days."""
    repo = await _get_repo_or_404(repo_id, current_user.id, db)
    since = datetime.now(timezone.utc) - timedelta(days=days)

    pr_result = await db.execute(
        select(PullRequest).where(
            PullRequest.repo_id == repo.id,
            PullRequest.pr_created_at >= since,
        )
    )
    prs = pr_result.scalars().all()

    # Group by author
    author_data: dict[str, dict] = {}
    for pr in prs:
        if pr.author_login not in author_data:
            author_data[pr.author_login] = {"prs": [], "risk_scores": [], "findings": 0}
        author_data[pr.author_login]["prs"].append(pr.id)

    # Enrich with analysis data
    for author, data in author_data.items():
        if not data["prs"]:
            continue
        analyses_result = await db.execute(
            select(PRAnalysis).where(
                PRAnalysis.pr_id.in_(data["prs"]),
                PRAnalysis.status == "completed",
            )
        )
        analyses = analyses_result.scalars().all()
        for a in analyses:
            if a.risk_score is not None:
                data["risk_scores"].append(a.risk_score)

        if analyses:
            findings_result = await db.execute(
                select(func.count(Finding.id)).where(
                    Finding.analysis_id.in_([a.id for a in analyses])
                )
            )
            data["findings"] = findings_result.scalar() or 0

    return [
        ContributorStat(
            author_login=author,
            pr_count=len(data["prs"]),
            avg_risk_score=(
                round(sum(data["risk_scores"]) / len(data["risk_scores"]), 1)
                if data["risk_scores"]
                else None
            ),
            total_findings=data["findings"],
        )
        for author, data in sorted(author_data.items(), key=lambda x: -len(x[1]["prs"]))
    ]


# ── Helper ────────────────────────────────────────────────────────────────────

async def _get_repo_or_404(
    repo_id: str, user_id: uuid.UUID, db: AsyncSession
) -> Repository:
    result = await db.execute(
        select(Repository).where(
            Repository.id == uuid.UUID(repo_id),
            Repository.owner_id == user_id,
        )
    )
    repo = result.scalar_one_or_none()
    if not repo:
        raise HTTPException(status_code=404, detail="Repository not found.")
    return repo
