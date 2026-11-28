"""
Repository health score computation.

Called after every completed PR analysis so the dashboard trend line stays fresh.
Kept out of the router so both the API and the Celery worker can use it.
"""

import logging
import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.pr_models import Finding, PRAnalysis, PullRequest, RepoHealthScore

logger = logging.getLogger(__name__)


async def compute_and_save_health_score(repo_id: uuid.UUID, db: AsyncSession) -> RepoHealthScore:
    """
    Compute a 0-100 health score for a repository from the last 30 days and save it.

    Score = average of:
      * "quality"  = 100 - average PR risk score
      * "security" = % of analysed PRs with no security finding
      * "activity" = PRs per week x 10 (capped at 100) — rewards steady delivery
    """
    since = datetime.now(timezone.utc) - timedelta(days=30)

    # PR frequency (PRs per week over the last 30 days ~ 4 weeks)
    pr_count = (
        await db.execute(
            select(func.count(PullRequest.id)).where(
                PullRequest.repo_id == repo_id,
                PullRequest.pr_created_at >= since,
            )
        )
    ).scalar() or 0
    pr_frequency = round(pr_count / 4.0, 2)

    # Average PR risk
    avg_risk = (
        await db.execute(
            select(func.avg(PRAnalysis.risk_score))
            .join(PullRequest, PRAnalysis.pr_id == PullRequest.id)
            .where(
                PullRequest.repo_id == repo_id,
                PRAnalysis.status == "completed",
                PullRequest.pr_created_at >= since,
            )
        )
    ).scalar()

    # Security score: share of completed analyses that have NO security finding
    analysis_ids = [
        row[0]
        for row in (
            await db.execute(
                select(PRAnalysis.id)
                .join(PullRequest, PRAnalysis.pr_id == PullRequest.id)
                .where(PullRequest.repo_id == repo_id, PRAnalysis.status == "completed")
            )
        ).fetchall()
    ]

    security_score = 100.0
    if analysis_ids:
        with_security = (
            await db.execute(
                select(func.count(Finding.analysis_id.distinct())).where(
                    Finding.analysis_id.in_(analysis_ids),
                    Finding.category == "security",
                )
            )
        ).scalar() or 0
        security_score = round((1 - with_security / len(analysis_ids)) * 100, 1)

    components: list[float] = []
    if avg_risk is not None:
        components.append(100 - float(avg_risk))
    components.append(security_score)
    if pr_frequency > 0:
        components.append(min(pr_frequency * 10, 100))

    overall = round(sum(components) / len(components), 1) if components else 50.0

    score = RepoHealthScore(
        repo_id=repo_id,
        overall_score=overall,
        pr_frequency=pr_frequency,
        avg_pr_risk=float(avg_risk) if avg_risk is not None else None,
        bug_density=None,  # not measured yet (needs static analysis integration)
        code_complexity=None,  # not measured yet
        security_score=security_score,
    )
    db.add(score)
    await db.commit()
    await db.refresh(score)
    logger.info("Saved health score %.1f for repo %s", overall, repo_id)
    return score
