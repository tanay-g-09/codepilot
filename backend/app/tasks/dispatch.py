"""
Starts a PR analysis. One function, two ways to run it:

  ANALYSIS_MODE=celery  (default) -> push the job to a Celery worker through Redis.
                                     Best when you can run a worker + Redis (Docker, Railway…).
  ANALYSIS_MODE=inline            -> run it as a background task inside the web server itself.
                                     No Redis and no worker needed, so it fits free hosting
                                     (one free web service + a free Postgres database).

Trade-off of inline mode: if the server restarts mid-analysis the job is lost. That is handled
in app.main — on startup any analysis still marked pending/running is marked failed so the UI
offers "Re-run Analysis" instead of spinning forever.
"""

import asyncio
import logging

from app.config import get_settings

logger = logging.getLogger(__name__)

# asyncio only keeps weak references to tasks; holding them here stops them being garbage-collected mid-run.
_running: set[asyncio.Task] = set()


async def _run_inline(analysis_id: str, pr_id: str, repo_full_name: str, pr_number: int, access_token: str) -> None:
    from app.tasks.analysis_tasks import _analyze_pr_async

    try:
        await _analyze_pr_async(analysis_id, pr_id, repo_full_name, pr_number, access_token)
    except Exception:  # noqa: BLE001 — the pipeline already recorded the failure on the analysis row
        logger.exception("Inline analysis %s failed", analysis_id)


def enqueue_analysis(
    *, analysis_id: str, pr_id: str, repo_full_name: str, pr_number: int, access_token: str
) -> None:
    """Start the analysis. Must be called from async code (a running event loop) in inline mode."""
    if get_settings().analysis_mode == "inline":
        task = asyncio.create_task(_run_inline(analysis_id, pr_id, repo_full_name, pr_number, access_token))
        _running.add(task)
        task.add_done_callback(_running.discard)
        return

    from app.tasks.analysis_tasks import analyze_pr_task

    analyze_pr_task.delay(
        analysis_id=analysis_id,
        pr_id=pr_id,
        repo_full_name=repo_full_name,
        pr_number=pr_number,
        access_token=access_token,
    )
