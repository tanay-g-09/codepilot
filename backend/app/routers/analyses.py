"""
Analyses router.
Returns analysis results and individual findings for a PR.
Also allows triggering a manual analysis.
"""

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.middleware.auth_middleware import CurrentUser
from app.models.pr_models import Finding, PRAnalysis, PullRequest
from app.models.repository import Repository

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/analyses", tags=["analyses"])


# ── Schemas ───────────────────────────────────────────────────────────────────

class FindingResponse(BaseModel):
    id: str
    category: str
    severity: str
    file_path: str | None
    line_number: int | None
    message: str
    suggestion: str | None
    tool: str | None


class AnalysisResponse(BaseModel):
    id: str
    pr_id: str
    status: str
    risk_score: int | None
    ai_summary: str | None
    ai_risk_level: str | None
    ai_suggestions: list | None
    summary_stats: dict | None
    analyzed_at: str | None
    created_at: str
    error_message: str | None = None  # why a failed analysis failed (shown to the repo owner only)
    findings: list[FindingResponse] = []


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("/{analysis_id}", response_model=AnalysisResponse)
async def get_analysis(
    analysis_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> AnalysisResponse:
    """Get the full result of a single PR analysis, including all findings."""
    analysis = await _get_analysis_or_404(analysis_id, current_user.id, db)

    # Load findings
    findings_result = await db.execute(
        select(Finding)
        .where(Finding.analysis_id == analysis.id)
        .order_by(Finding.severity)
    )
    findings = findings_result.scalars().all()

    return _analysis_to_response(analysis, findings)


@router.get("/{analysis_id}/findings", response_model=list[FindingResponse])
async def get_findings(
    analysis_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
    severity: str | None = None,
    category: str | None = None,
    limit: int = 50,
    offset: int = 0,
) -> list[FindingResponse]:
    """
    Return paginated findings for an analysis.
    Optional filters: severity, category.
    """
    await _get_analysis_or_404(analysis_id, current_user.id, db)

    query = select(Finding).where(Finding.analysis_id == uuid.UUID(analysis_id))
    if severity:
        query = query.where(Finding.severity == severity)
    if category:
        query = query.where(Finding.category == category)
    query = query.order_by(Finding.severity).offset(offset).limit(limit)

    result = await db.execute(query)
    findings = result.scalars().all()
    return [_finding_to_response(f) for f in findings]


@router.post("/trigger/{pr_id}", status_code=status.HTTP_202_ACCEPTED)
async def trigger_manual_analysis(
    pr_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> dict:
    """
    Manually trigger a PR analysis outside of a webhook event.
    Useful for re-running analysis or for PRs that predate the webhook.
    """
    # Fetch PR and verify ownership
    pr_result = await db.execute(
        select(PullRequest)
        .join(Repository, PullRequest.repo_id == Repository.id)
        .where(
            PullRequest.id == uuid.UUID(pr_id),
            Repository.owner_id == current_user.id,
        )
    )
    pull_request = pr_result.scalar_one_or_none()
    if not pull_request:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Pull request not found.")

    repo_result = await db.execute(
        select(Repository).where(Repository.id == pull_request.repo_id)
    )
    repository = repo_result.scalar_one_or_none()

    from app.utils.crypto import decrypt_token
    access_token = decrypt_token(current_user.access_token_encrypted)

    # Create analysis record
    analysis = PRAnalysis(
        pr_id=pull_request.id,
        user_id=current_user.id,
        status="pending",
        created_at=datetime.now(timezone.utc),
    )
    db.add(analysis)
    await db.commit()
    await db.refresh(analysis)

    # Enqueue task
    from app.tasks.dispatch import enqueue_analysis
    enqueue_analysis(
        analysis_id=str(analysis.id),
        pr_id=str(pull_request.id),
        repo_full_name=repository.full_name,
        pr_number=pull_request.github_pr_number,
        access_token=access_token,
    )

    return {"analysis_id": str(analysis.id), "status": "pending"}


# ── Helpers ───────────────────────────────────────────────────────────────────

async def _get_analysis_or_404(
    analysis_id: str, user_id, db: AsyncSession
) -> PRAnalysis:
    """
    Fetch an analysis, verifying the requesting user owns the repository it belongs to.
    """
    result = await db.execute(
        select(PRAnalysis)
        .join(PullRequest, PRAnalysis.pr_id == PullRequest.id)
        .join(Repository, PullRequest.repo_id == Repository.id)
        .where(
            PRAnalysis.id == uuid.UUID(analysis_id),
            Repository.owner_id == user_id,
        )
    )
    analysis = result.scalar_one_or_none()
    if not analysis:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analysis not found.")
    return analysis


def _analysis_to_response(analysis: PRAnalysis, findings: list[Finding]) -> AnalysisResponse:
    return AnalysisResponse(
        id=str(analysis.id),
        pr_id=str(analysis.pr_id),
        status=analysis.status,
        risk_score=analysis.risk_score,
        ai_summary=analysis.ai_summary,
        ai_risk_level=analysis.ai_risk_level,
        ai_suggestions=analysis.ai_suggestions,
        summary_stats=None,
        analyzed_at=analysis.analyzed_at.isoformat() if analysis.analyzed_at else None,
        created_at=analysis.created_at.isoformat(),
        error_message=(analysis.error_message or None) and analysis.error_message[:300],
        findings=[_finding_to_response(f) for f in findings],
    )


def _finding_to_response(f: Finding) -> FindingResponse:
    return FindingResponse(
        id=str(f.id),
        category=f.category,
        severity=f.severity,
        file_path=f.file_path,
        line_number=f.line_number,
        message=f.message,
        suggestion=f.suggestion,
        tool=f.tool,
    )
