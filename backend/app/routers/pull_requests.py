"""
Pull requests router.
Lists PRs for a repository with their latest analysis status,
and handles syncing from GitHub.
"""

import asyncio
import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.middleware.auth_middleware import CurrentUser
from app.models.pr_models import Finding, PRAnalysis, PullRequest
from app.models.repository import Repository
from app.services.analyzer.diff_parser import parse_diff
from app.services.analyzer.diff_view import diff_to_view
from app.services.github_service import GitHubService
from app.utils.crypto import decrypt_token

logger = logging.getLogger(__name__)
router = APIRouter(tags=["pull_requests"])


# ── Schemas ───────────────────────────────────────────────────────────────────

class LatestAnalysis(BaseModel):
    id: str
    status: str
    risk_score: int | None
    ai_risk_level: str | None
    analyzed_at: str | None
    # Findings grouped for the UI: critical+error -> blocking, warning, info -> suggestion.
    finding_counts: dict[str, int] = {"blocking": 0, "warning": 0, "suggestion": 0}


class PullRequestResponse(BaseModel):
    id: str
    github_pr_number: int
    title: str
    author_login: str
    state: str
    base_branch: str
    head_branch: str
    additions: int
    deletions: int
    changed_files: int
    github_url: str
    pr_created_at: str
    pr_merged_at: str | None
    latest_analysis: LatestAnalysis | None


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("/repos/{repo_id}/prs", response_model=list[PullRequestResponse])
async def list_pull_requests(
    repo_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
    state: str | None = Query(default=None, description="Filter by state: open/closed/merged"),
    limit: int = Query(default=25, le=100),
    offset: int = Query(default=0, ge=0),
) -> list[PullRequestResponse]:
    """
    List pull requests for a repository, ordered by creation date desc.
    Each PR includes its most recent analysis summary.
    """
    repo = await _get_repo_or_404(repo_id, current_user.id, db)

    query = (
        select(PullRequest)
        .where(PullRequest.repo_id == repo.id)
        .order_by(desc(PullRequest.pr_created_at))
        .offset(offset)
        .limit(limit)
    )
    if state:
        query = query.where(PullRequest.state == state)

    result = await db.execute(query)
    prs = result.scalars().all()

    # Batch fetch latest analyses for all PRs
    pr_ids = [pr.id for pr in prs]
    analyses_map: dict[uuid.UUID, PRAnalysis] = {}

    if pr_ids:
        # Subquery: latest analysis per PR
        for pr_id_val in pr_ids:
            analysis_result = await db.execute(
                select(PRAnalysis)
                .where(PRAnalysis.pr_id == pr_id_val)
                .order_by(desc(PRAnalysis.created_at))
                .limit(1)
            )
            analysis = analysis_result.scalar_one_or_none()
            if analysis:
                analyses_map[pr_id_val] = analysis

    counts = await _finding_counts(db, [a.id for a in analyses_map.values()])
    return [
        _pr_to_response(pr, analyses_map.get(pr.id), counts.get(a.id) if (a := analyses_map.get(pr.id)) else None)
        for pr in prs
    ]


@router.post(
    "/repos/{repo_id}/prs/sync",
    status_code=status.HTTP_202_ACCEPTED,
)
async def sync_pull_requests(
    repo_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """
    Manually sync pull requests from GitHub.
    Useful for repositories connected after PRs were already created.
    """
    repo = await _get_repo_or_404(repo_id, current_user.id, db)
    access_token = decrypt_token(current_user.access_token_encrypted)
    github = GitHubService(access_token)

    try:
        prs_data = github.get_pull_requests(repo.full_name, state="all", limit=50)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to fetch PRs from GitHub: {exc}",
        )

    synced = 0
    for pr_data in prs_data:
        existing = await db.execute(
            select(PullRequest).where(
                PullRequest.repo_id == repo.id,
                PullRequest.github_pr_number == pr_data.number,
            )
        )
        pr = existing.scalar_one_or_none()

        if pr is None:
            pr = PullRequest(
                repo_id=repo.id,
                github_pr_number=pr_data.number,
                title=pr_data.title,
                body=pr_data.body,
                author_login=pr_data.author_login,
                state=pr_data.state,
                base_branch=pr_data.base_branch,
                head_branch=pr_data.head_branch,
                additions=pr_data.additions,
                deletions=pr_data.deletions,
                changed_files=pr_data.changed_files,
                github_url=pr_data.github_url,
                head_sha=pr_data.head_sha,
                pr_created_at=pr_data.created_at,
                pr_merged_at=pr_data.merged_at,
            )
            db.add(pr)
            synced += 1
        else:
            pr.state = pr_data.state
            pr.additions = pr_data.additions
            pr.deletions = pr_data.deletions
            pr.changed_files = pr_data.changed_files
            pr.synced_at = datetime.now(timezone.utc)

    # Update last_synced_at on the repo
    repo.last_synced_at = datetime.now(timezone.utc)
    await db.commit()

    logger.info("Synced %d new PRs for repo %s", synced, repo.full_name)
    return {"synced_count": synced, "total_fetched": len(prs_data)}


@router.get("/repos/{repo_id}/prs/{pr_number}", response_model=PullRequestResponse)
async def get_pull_request(
    repo_id: str,
    pr_number: int,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> PullRequestResponse:
    """Get a single pull request by its GitHub PR number."""
    repo = await _get_repo_or_404(repo_id, current_user.id, db)

    result = await db.execute(
        select(PullRequest).where(
            PullRequest.repo_id == repo.id,
            PullRequest.github_pr_number == pr_number,
        )
    )
    pr = result.scalar_one_or_none()
    if not pr:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pull request not found.")

    # Fetch latest analysis
    analysis_result = await db.execute(
        select(PRAnalysis)
        .where(PRAnalysis.pr_id == pr.id)
        .order_by(desc(PRAnalysis.created_at))
        .limit(1)
    )
    latest_analysis = analysis_result.scalar_one_or_none()

    counts = await _finding_counts(db, [latest_analysis.id] if latest_analysis else [])
    return _pr_to_response(pr, latest_analysis, counts.get(latest_analysis.id) if latest_analysis else None)



@router.get("/repos/{repo_id}/prs/{pr_number}/diff")
async def get_pull_request_diff(
    repo_id: str,
    pr_number: int,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """
    Return the changed files and line-by-line diff of a pull request, fetched live from
    GitHub (nothing is stored). Used by the PR review screen's file list and diff viewer.
    """
    repo = await _get_repo_or_404(repo_id, current_user.id, db)
    github = GitHubService(decrypt_token(current_user.access_token_encrypted))
    try:
        raw_diff = await asyncio.to_thread(github.get_pr_diff, repo.full_name, pr_number)
    except Exception as exc:  # noqa: BLE001 — network/GitHub errors become a clean 502
        logger.warning("Could not fetch diff for %s#%d: %s", repo.full_name, pr_number, exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not fetch the diff from GitHub.",
        ) from exc
    return diff_to_view(parse_diff(raw_diff))


# ── Helpers ───────────────────────────────────────────────────────────────────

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
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found.")
    return repo


_SEVERITY_BUCKET = {"critical": "blocking", "error": "blocking", "warning": "warning", "info": "suggestion"}


async def _finding_counts(
    db: AsyncSession, analysis_ids: list[uuid.UUID]
) -> dict[uuid.UUID, dict[str, int]]:
    """One grouped query: {analysis_id: {"blocking": n, "warning": n, "suggestion": n}}."""
    if not analysis_ids:
        return {}
    rows = await db.execute(
        select(Finding.analysis_id, Finding.severity, func.count())
        .where(Finding.analysis_id.in_(analysis_ids))
        .group_by(Finding.analysis_id, Finding.severity)
    )
    out: dict[uuid.UUID, dict[str, int]] = {}
    for analysis_id, severity, n in rows.all():
        bucket = out.setdefault(analysis_id, {"blocking": 0, "warning": 0, "suggestion": 0})
        bucket[_SEVERITY_BUCKET.get(severity, "suggestion")] += n
    return out


def _pr_to_response(
    pr: PullRequest, analysis: PRAnalysis | None, counts: dict[str, int] | None = None
) -> PullRequestResponse:
    latest = None
    if analysis:
        latest = LatestAnalysis(
            id=str(analysis.id),
            status=analysis.status,
            risk_score=analysis.risk_score,
            ai_risk_level=analysis.ai_risk_level,
            analyzed_at=analysis.analyzed_at.isoformat() if analysis.analyzed_at else None,
            finding_counts=counts or {"blocking": 0, "warning": 0, "suggestion": 0},
        )
    return PullRequestResponse(
        id=str(pr.id),
        github_pr_number=pr.github_pr_number,
        title=pr.title,
        author_login=pr.author_login,
        state=pr.state,
        base_branch=pr.base_branch,
        head_branch=pr.head_branch,
        additions=pr.additions,
        deletions=pr.deletions,
        changed_files=pr.changed_files,
        github_url=pr.github_url,
        pr_created_at=pr.pr_created_at.isoformat(),
        pr_merged_at=pr.pr_merged_at.isoformat() if pr.pr_merged_at else None,
        latest_analysis=latest,
    )
