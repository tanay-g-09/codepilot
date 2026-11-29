"""enqueue_analysis must pick the right runner for ANALYSIS_MODE."""

import asyncio

import pytest

from app.tasks import dispatch

ARGS = dict(analysis_id="a", pr_id="p", repo_full_name="o/r", pr_number=7, access_token="t")


class _Settings:
    def __init__(self, mode):
        self.analysis_mode = mode


@pytest.mark.asyncio
async def test_inline_mode_runs_pipeline_in_process(monkeypatch):
    calls = []

    async def fake_pipeline(*a, **k):
        calls.append(a)

    monkeypatch.setattr(dispatch, "get_settings", lambda: _Settings("inline"))
    monkeypatch.setattr("app.tasks.analysis_tasks._analyze_pr_async", fake_pipeline)

    dispatch.enqueue_analysis(**ARGS)
    await asyncio.gather(*list(dispatch._running))  # wait for the background task

    assert calls == [("a", "p", "o/r", 7, "t")]
    assert not dispatch._running  # finished tasks are released


@pytest.mark.asyncio
async def test_inline_mode_swallows_pipeline_errors(monkeypatch):
    async def boom(*a, **k):
        raise RuntimeError("github down")

    monkeypatch.setattr(dispatch, "get_settings", lambda: _Settings("inline"))
    monkeypatch.setattr("app.tasks.analysis_tasks._analyze_pr_async", boom)

    dispatch.enqueue_analysis(**ARGS)
    await asyncio.gather(*list(dispatch._running))  # must not raise


def test_celery_mode_uses_the_queue(monkeypatch):
    sent = []
    monkeypatch.setattr(dispatch, "get_settings", lambda: _Settings("celery"))
    monkeypatch.setattr("app.tasks.analysis_tasks.analyze_pr_task.delay", lambda **kw: sent.append(kw))

    dispatch.enqueue_analysis(**ARGS)

    assert sent == [ARGS]
