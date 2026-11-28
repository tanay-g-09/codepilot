"""
GitHub webhook receiver.
Validates the HMAC-SHA256 signature, parses the event,
creates a PRAnalysis record, and enqueues the Celery analysis task.
Returns 200 immediately — GitHub requires a response within 10 seconds.
"""

import logging
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.models.pr_models import PRAnalysis, PullRequest
from app.models.repository import Repository
from app.models.user import User
from app.utils.crypto import decrypt_token, verify_github_signature

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/webhooks", tags=["webhooks"])
settings = get_settings()


@router.post("/github", status_code=status.HTTP_200_OK)
async def github_webhook(
    request: Request,
    db: AsyncSession = Depends(get_db),
    x_hub_signature_256: str | None = Header(default=None),
    x_github_event: str | None = Header(default=None),
):
    """
    Receive and process GitHub webhook events.
    Only `pull_request` events trigger analysis.
    """
    # ── 1. Read raw body for HMAC verification ────────────────────────────────
    body = await request.body()

    if not verify_github_signature(body, x_hub_signature_256 or "", settings.github_webhook_secret):
        logger.warning("Webhook received with invalid signature.")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid webhook signature.",
        )

    # ── 2. Parse payload ──────────────────────────────────────────────────────
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid JSON payload.")

    event_type = x_github_event or "unknown"
    logger.info("Received GitHub event: %s", event_type)

    # Only handle pull_request events
    if event_type != "pull_request":
        return {"message": f"Event '{event_type}' acknowledged but not processed."}

    action = payload.get("action", "")
    if action not in ("opened", "synchronize", "reopened"):
        return {"message": f"PR action '{action}' acknowledged but not processed."}

    pr_data = payload.get("pull_request", {})
    repo_data = payload.get("repository", {})

    github_repo_id = str(repo_data.get("id", ""))
    pr_number = pr_data.get("number")

    if not github_repo_id or not pr_number:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Missing repo or PR data.")

    # ── 3. Look up repository in our database ─────────────────────────────────
    repo_result = await db.execute(
        select(Repository).where(Repository.github_repo_id == github_repo_id)
    )
    repository = repo_result.scalar_one_or_none()

    if not repository:
        logger.info("Received webhook for unregistered repo %s — ignoring.", github_repo_id)
        return {"message": "Repository not registered with CodePilot."}

    # ── 4. Upsert PullRequest record ──────────────────────────────────────────
    pr_result = await db.execute(
        select(PullRequest).where(
            PullRequest.repo_id == repository.id,
            PullRequest.github_pr_number == pr_number,
        )
    )
    pull_request = pr_result.scalar_one_or_none()

    head_info = pr_data.get("head", {})
    base_info = pr_data.get("base", {})
    user_info = pr_data.get("user", {})

    pr_state = "merged" if pr_data.get("merged") else pr_data.get("state", "open")

    if pull_request is None:
        pull_request = PullRequest(
            repo_id=repository.id,
            github_pr_number=pr_number,
            title=pr_data.get("title", ""),
            body=pr_data.get("body"),
            author_login=user_info.get("login", "unknown"),
            state=pr_state,
            base_branch=base_info.get("ref", ""),
            head_branch=head_info.get("ref", ""),
            additions=pr_data.get("additions", 0),
            deletions=pr_data.get("deletions", 0),
            changed_files=pr_data.get("changed_files", 0),
            github_url=pr_data.get("html_url", ""),
            head_sha=head_info.get("sha"),
            pr_created_at=datetime.fromisoformat(
                pr_data["created_at"].replace("Z", "+00:00")
            ),
            pr_merged_at=(
                datetime.fromisoformat(pr_data["merged_at"].replace("Z", "+00:00"))
                if pr_data.get("merged_at")
                else None
            ),
        )
        db.add(pull_request)
    else:
        pull_request.state = pr_state
        pull_request.additions = pr_data.get("additions", 0)
        pull_request.deletions = pr_data.get("deletions", 0)
        pull_request.changed_files = pr_data.get("changed_files", 0)
        pull_request.head_sha = head_info.get("sha")
        pull_request.synced_at = datetime.now(timezone.utc)

    await db.flush()  # Get the pull_request.id before creating analysis

    # ── 5. Create PRAnalysis record ───────────────────────────────────────────
    analysis = PRAnalysis(
        pr_id=pull_request.id,
        user_id=None,   # Triggered by webhook, not a user request
        status="pending",
    )
    db.add(analysis)
    await db.commit()
    await db.refresh(analysis)
    await db.refresh(pull_request)

    # ── 6. Decrypt GitHub token for the repo owner and enqueue task ──────────
    owner_result = await db.execute(select(User).where(User.id == repository.owner_id))
    owner = owner_result.scalar_one_or_none()
    if not owner:
        logger.error("No owner found for repo %s", repository.full_name)
        return {"message": "Owner not found, analysis not triggered."}

    access_token = decrypt_token(owner.access_token_encrypted)

    # Import here to avoid circular imports at module load time
    from app.tasks.analysis_tasks import analyze_pr_task

    analyze_pr_task.delay(
        analysis_id=str(analysis.id),
        pr_id=str(pull_request.id),
        repo_full_name=repository.full_name,
        pr_number=pr_number,
        access_token=access_token,
    )

    logger.info(
        "Enqueued analysis %s for PR #%d in %s",
        analysis.id, pr_number, repository.full_name,
    )
    return {
        "message": "Analysis enqueued.",
        "analysis_id": str(analysis.id),
    }
