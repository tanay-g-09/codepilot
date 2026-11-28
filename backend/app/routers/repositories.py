"""
Repositories router.
Connect GitHub repos, list them, sync PRs, and view health scores.
"""

import logging

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.middleware.auth_middleware import CurrentUser
from app.models.pr_models import RepoHealthScore
from app.models.repository import Repository
from app.services.github_service import GitHubService
from app.utils.crypto import decrypt_token

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/repos", tags=["repositories"])
settings = get_settings()


# ── Schemas ───────────────────────────────────────────────────────────────────

class ConnectRepoRequest(BaseModel):
    full_name: str  # "owner/repo"


class RepositoryResponse(BaseModel):
    id: str
    github_repo_id: str
    full_name: str
    description: str | None
    default_branch: str
    language: str | None
    is_private: bool
    webhook_active: bool
    last_synced_at: str | None = None


class HealthScoreResponse(BaseModel):
    overall_score: float
    pr_frequency: float | None
    avg_pr_risk: float | None
    bug_density: float | None
    code_complexity: float | None
    security_score: float | None
    calculated_at: str


# ── Routes ────────────────────────────────────────────────────────────────────

@router.get("", response_model=list[RepositoryResponse])
async def list_repositories(
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> list[RepositoryResponse]:
    """List all repositories connected by the current user."""
    result = await db.execute(
        select(Repository).where(Repository.owner_id == current_user.id)
    )
    repos = result.scalars().all()
    return [_repo_to_response(r) for r in repos]


@router.post("", response_model=RepositoryResponse, status_code=status.HTTP_201_CREATED)
async def connect_repository(
    body: ConnectRepoRequest,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> RepositoryResponse:
    """
    Connect a GitHub repository to CodePilot.
    Fetches repo metadata from GitHub and registers a webhook.
    """
    # Check not already connected
    existing = await db.execute(
        select(Repository).where(
            Repository.owner_id == current_user.id,
            Repository.full_name == body.full_name,
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Repository already connected.",
        )

    access_token = decrypt_token(current_user.access_token_encrypted)
    github = GitHubService(access_token)

    # Fetch repo metadata from GitHub
    try:
        repo_data = github.get_repo(body.full_name)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not fetch repository from GitHub: {exc}",
        )

    # Register webhook
    webhook_id = None
    webhook_active = False
    callback_url = f"{settings.app_url}/api/v1/webhooks/github"
    try:
        webhook_id = github.register_webhook(
            body.full_name, callback_url, settings.github_webhook_secret
        )
        webhook_active = True
    except Exception as exc:
        logger.warning("Could not register webhook for %s: %s", body.full_name, exc)

    repository = Repository(
        owner_id=current_user.id,
        github_repo_id=repo_data.github_id,
        full_name=repo_data.full_name,
        description=repo_data.description,
        default_branch=repo_data.default_branch,
        language=repo_data.language,
        is_private=repo_data.is_private,
        webhook_id=webhook_id,
        webhook_active=webhook_active,
    )
    db.add(repository)
    await db.commit()
    await db.refresh(repository)

    logger.info("User %s connected repo %s", current_user.username, body.full_name)
    return _repo_to_response(repository)


@router.get("/{repo_id}", response_model=RepositoryResponse)
async def get_repository(
    repo_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> RepositoryResponse:
    """Get details for a single connected repository."""
    repo = await _get_repo_or_404(repo_id, current_user.id, db)
    return _repo_to_response(repo)


@router.delete("/{repo_id}", status_code=status.HTTP_204_NO_CONTENT)
async def disconnect_repository(
    repo_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
) -> None:
    """Disconnect a repository and remove the GitHub webhook."""
    repo = await _get_repo_or_404(repo_id, current_user.id, db)

    # Clean up GitHub webhook
    if repo.webhook_id:
        access_token = decrypt_token(current_user.access_token_encrypted)
        github = GitHubService(access_token)
        github.delete_webhook(repo.full_name, repo.webhook_id)

    await db.delete(repo)
    await db.commit()
    logger.info("User %s disconnected repo %s", current_user.username, repo.full_name)


@router.get("/{repo_id}/health", response_model=list[HealthScoreResponse])
async def get_health_scores(
    repo_id: str,
    current_user: CurrentUser,
    db: AsyncSession = Depends(get_db),
    limit: int = 10,
) -> list[HealthScoreResponse]:
    """Return the most recent health scores for a repository."""
    await _get_repo_or_404(repo_id, current_user.id, db)

    from uuid import UUID
    result = await db.execute(
        select(RepoHealthScore)
        .where(RepoHealthScore.repo_id == UUID(repo_id))
        .order_by(RepoHealthScore.calculated_at.desc())
        .limit(limit)
    )
    scores = result.scalars().all()
    return [
        HealthScoreResponse(
            overall_score=s.overall_score,
            pr_frequency=s.pr_frequency,
            avg_pr_risk=s.avg_pr_risk,
            bug_density=s.bug_density,
            code_complexity=s.code_complexity,
            security_score=s.security_score,
            calculated_at=s.calculated_at.isoformat(),
        )
        for s in scores
    ]


# ── Helpers ───────────────────────────────────────────────────────────────────

async def _get_repo_or_404(repo_id: str, user_id, db: AsyncSession) -> Repository:
    from uuid import UUID
    result = await db.execute(
        select(Repository).where(
            Repository.id == UUID(repo_id),
            Repository.owner_id == user_id,
        )
    )
    repo = result.scalar_one_or_none()
    if not repo:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Repository not found.")
    return repo


def _repo_to_response(r: Repository) -> RepositoryResponse:
    return RepositoryResponse(
        id=str(r.id),
        github_repo_id=r.github_repo_id,
        full_name=r.full_name,
        description=r.description,
        default_branch=r.default_branch,
        language=r.language,
        is_private=r.is_private,
        webhook_active=r.webhook_active,
        last_synced_at=r.last_synced_at.isoformat() if r.last_synced_at else None,
    )
