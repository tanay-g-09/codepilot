"""
Celery application and the core PR analysis task.

Pipeline (runs in the worker process, NOT in the web request):
  1. Fetch the PR diff from GitHub
  2. Parse the diff into FileDiff objects
  3. Run the rule engine (fast, deterministic checks)
  4. Ask Gemini for an AI review
  5. Aggregate everything into one 0-100 risk score
  6. Save results to PostgreSQL
  7. Update the repository health score
  8. Post a GitHub Check Run on the PR
"""

import asyncio
import logging
import uuid
from datetime import datetime, timezone

from celery import Celery
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

# ── Celery app ────────────────────────────────────────────────────────────────
celery_app = Celery(
    "codepilot",
    broker=settings.celery_broker_url,
    backend=settings.celery_result_backend,
)

celery_app.conf.update(
    task_serializer="json",
    result_serializer="json",
    accept_content=["json"],
    timezone="UTC",
    enable_utc=True,
    task_acks_late=True,  # only acknowledge after the task finishes (safer retries)
    task_reject_on_worker_lost=True,
    worker_prefetch_multiplier=1,  # analysis is heavy: one task at a time per worker
)


def _run_async(coro):
    """Run an async function from a normal (sync) Celery task."""
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


@celery_app.task(
    name="app.tasks.analysis_tasks.analyze_pr_task",
    bind=True,
    max_retries=3,
    default_retry_delay=30,
    autoretry_for=(Exception,),
    retry_backoff=True,
)
def analyze_pr_task(
    self,
    analysis_id: str,
    pr_id: str,
    repo_full_name: str,
    pr_number: int,
    access_token: str,
):
    """Entry point called by the webhook receiver / manual trigger endpoint."""
    logger.info("Starting analysis %s for PR #%d in %s", analysis_id, pr_number, repo_full_name)
    return _run_async(
        _analyze_pr_async(analysis_id, pr_id, repo_full_name, pr_number, access_token)
    )


async def _analyze_pr_async(
    analysis_id: str,
    pr_id: str,
    repo_full_name: str,
    pr_number: int,
    access_token: str,
    github=None,
    ai_engine=None,
) -> dict:
    """
    Async implementation of the pipeline.

    `github` and `ai_engine` can be injected, which lets the tests run the whole
    pipeline without touching the real GitHub or Gemini APIs.

    A fresh database engine (with NullPool) is created per task because each
    Celery task runs in its own event loop; sharing a pooled engine across
    loops causes "attached to a different loop" errors.
    """
    engine = create_async_engine(settings.database_url, poolclass=NullPool)
    session_factory = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with session_factory() as db:
            return await _run_pipeline(
                db, analysis_id, pr_id, repo_full_name, pr_number, access_token, github, ai_engine
            )
    finally:
        await engine.dispose()


async def _run_pipeline(
    db: AsyncSession,
    analysis_id: str,
    pr_id: str,
    repo_full_name: str,
    pr_number: int,
    access_token: str,
    github,
    ai_engine,
) -> dict:
    # Imported here so merely importing this module (e.g. by the web server) stays light.
    from app.models.pr_models import Finding, PRAnalysis, PullRequest
    from app.services.ai.gemini_client import GeminiReviewEngine, review_to_findings
    from app.services.analyzer.aggregator import aggregate
    from app.services.analyzer.diff_parser import parse_diff
    from app.services.analyzer.rule_engine import run_rule_engine
    from app.services.github_service import GitHubService
    from app.services.insights_service import compute_and_save_health_score

    analysis = (
        await db.execute(select(PRAnalysis).where(PRAnalysis.id == uuid.UUID(analysis_id)))
    ).scalar_one_or_none()
    if analysis is None:
        logger.error("Analysis %s not found — aborting.", analysis_id)
        return {"status": "error", "reason": "analysis not found"}

    analysis.status = "running"
    await db.commit()

    try:
        github = github or GitHubService(access_token)
        ai_engine = ai_engine or GeminiReviewEngine()

        pr = (
            await db.execute(select(PullRequest).where(PullRequest.id == uuid.UUID(pr_id)))
        ).scalar_one_or_none()

        # 1-2. Fetch + parse the diff (blocking network call -> run in a thread)
        diff_text = await asyncio.to_thread(github.get_pr_diff, repo_full_name, pr_number)
        file_diffs = parse_diff(diff_text)
        total_additions = sum(len(f.added_lines) for f in file_diffs)
        total_deletions = sum(len(f.removed_lines) for f in file_diffs)

        # 3. Rule engine
        rule_dicts = [
            f.to_dict() for f in run_rule_engine(file_diffs, total_additions, total_deletions)
        ]

        # 4. AI review (never raises; returns an "unavailable" review on failure)
        ai_result = await asyncio.to_thread(
            ai_engine.review_pr,
            title=pr.title if pr else f"PR #{pr_number}",
            body=pr.body if pr else None,
            diff=diff_text,
            additions=total_additions,
            deletions=total_deletions,
            changed_files=len(file_diffs),
        )
        ai_findings = review_to_findings(ai_result)

        # 5. Aggregate into one risk score
        agg = aggregate(
            rule_findings=rule_dicts,
            static_findings=[],  # Bandit/Pylint/ESLint integration is a planned extension
            ai_findings=ai_findings,
            total_lines_changed=total_additions + total_deletions,
            additions=total_additions,
            deletions=total_deletions,
            ai_risk_level=ai_result.get("risk_level"),
        )

        # 6. Persist
        analysis.status = "completed"
        analysis.risk_score = agg.risk_score
        analysis.ai_summary = ai_result.get("summary", "")
        analysis.ai_suggestions = ai_result.get("suggestions", [])
        analysis.ai_risk_level = ai_result.get("risk_level", "low")
        analysis.rule_findings = rule_dicts
        analysis.static_findings = []
        analysis.error_message = None
        analysis.analyzed_at = datetime.now(timezone.utc)

        for f in agg.findings:
            db.add(
                Finding(
                    analysis_id=analysis.id,
                    category=f["category"],
                    severity=f["severity"],
                    file_path=f.get("file_path"),
                    line_number=f.get("line_number"),
                    message=f["message"],
                    suggestion=f.get("suggestion"),
                    tool=f.get("tool"),
                )
            )
        await db.commit()

        # 7. Health score (a failure here must not fail the analysis)
        if pr is not None:
            try:
                await compute_and_save_health_score(pr.repo_id, db)
            except Exception:  # noqa: BLE001
                logger.exception("Could not update health score for repo %s", pr.repo_id)
                await db.rollback()

        # 8. GitHub Check Run (the helper already swallows its own errors)
        if pr is not None and pr.head_sha:
            await asyncio.to_thread(
                github.post_check_run,
                full_name=repo_full_name,
                head_sha=pr.head_sha,
                title=f"Risk score: {agg.risk_score}/100 — {len(agg.findings)} finding(s)",
                summary=ai_result.get("summary") or "Analysis complete.",
                conclusion="success" if agg.risk_score < 50 else "failure",
                details=f"**Findings by severity:** {agg.summary_stats}",
            )

        logger.info(
            "Analysis %s complete. Risk %d, %d findings.", analysis_id, agg.risk_score, len(agg.findings)
        )
        return {"status": "completed", "risk_score": agg.risk_score}

    except Exception as exc:
        logger.exception("Analysis %s failed: %s", analysis_id, exc)
        await db.rollback()
        analysis.status = "failed"
        analysis.error_message = str(exc)[:2000]
        await db.commit()
        raise  # let Celery decide whether to retry
