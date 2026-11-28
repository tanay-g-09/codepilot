"""
End-to-end test of the PR analysis pipeline against a REAL PostgreSQL database.

GitHub and Gemini are replaced with tiny fakes, so no internet, tokens or API keys
are needed — but everything else (diff parser, rule engine, risk score, database
writes, health score) runs for real.

SAFETY: this test creates and DROPS all tables in the database it connects to.
It only runs when TEST_DATABASE_URL is set, and that must be a throw-away database:

    TEST_DATABASE_URL=postgresql+asyncpg://codepilot:codepilot_dev@localhost:5432/codepilot_test pytest
"""

import os
import uuid
from datetime import datetime, timezone

import pytest
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import NullPool

TEST_DB_URL = os.environ.get("TEST_DATABASE_URL")
pytestmark = pytest.mark.skipif(not TEST_DB_URL, reason="set TEST_DATABASE_URL to run")

SAMPLE_DIFF = """\
diff --git a/app/service.py b/app/service.py
--- a/app/service.py
+++ b/app/service.py
@@ -1,2 +1,5 @@
 import os
+password = "supersecret123"
+# TODO: remove this later
+def run(): pass
"""


class FakeGitHub:
    """Stands in for GitHubService."""

    def __init__(self, fail: bool = False) -> None:
        self.fail = fail
        self.check_runs: list[dict] = []

    def get_pr_diff(self, full_name: str, pr_number: int) -> str:
        if self.fail:
            raise RuntimeError("GitHub is down")
        return SAMPLE_DIFF

    def post_check_run(self, **kwargs) -> None:
        self.check_runs.append(kwargs)


class FakeAI:
    """Stands in for GeminiReviewEngine."""

    def review_pr(self, **kwargs) -> dict:
        return {
            "summary": "Adds a service module.",
            "risk_level": "medium",
            "suggestions": [
                {"file": "app/service.py", "line": 3, "message": "Vague name", "suggestion": "Rename it", "severity": "warning"}
            ],
            "refactoring_opportunities": ["Extract config loading"],
            "security_concerns": ["Credential committed to source control"],
            "positive_notes": [],
        }


@pytest.fixture
async def db_session_factory(monkeypatch):
    import app.models  # noqa: F401
    from app.database import Base
    from app.tasks import analysis_tasks

    # Point the worker code at the test database
    monkeypatch.setattr(analysis_tasks.settings, "database_url", TEST_DB_URL)

    engine = create_async_engine(TEST_DB_URL, poolclass=NullPool)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)

    yield async_sessionmaker(engine, expire_on_commit=False)

    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


async def _seed(session_factory) -> tuple[str, str]:
    """Insert a user, repo, PR and a pending analysis. Returns (analysis_id, pr_id)."""
    from app.models.pr_models import PRAnalysis, PullRequest
    from app.models.repository import Repository
    from app.models.user import User

    async with session_factory() as db:
        user = User(github_id="1", username="tester", access_token_encrypted="x")
        db.add(user)
        await db.flush()
        repo = Repository(owner_id=user.id, github_repo_id="42", full_name="tester/demo")
        db.add(repo)
        await db.flush()
        pr = PullRequest(
            repo_id=repo.id, github_pr_number=7, title="Add service", author_login="tester",
            state="open", base_branch="main", head_branch="feature", github_url="http://x",
            head_sha="abc123", pr_created_at=datetime.now(timezone.utc),
        )
        db.add(pr)
        await db.flush()
        analysis = PRAnalysis(pr_id=pr.id, status="pending")
        db.add(analysis)
        await db.commit()
        return str(analysis.id), str(pr.id)


async def test_pipeline_completes_and_saves_everything(db_session_factory):
    from app.models.pr_models import Finding, PRAnalysis, RepoHealthScore
    from app.tasks.analysis_tasks import _analyze_pr_async

    analysis_id, pr_id = await _seed(db_session_factory)
    github = FakeGitHub()

    result = await _analyze_pr_async(
        analysis_id, pr_id, "tester/demo", 7, "token", github=github, ai_engine=FakeAI()
    )

    assert result["status"] == "completed"
    # 20 (no tests) + 20 (2 security findings) + 5 (1 critical) + 2 (AI says medium) = 47
    assert result["risk_score"] == 47

    async with db_session_factory() as db:
        analysis = (await db.execute(select(PRAnalysis).where(PRAnalysis.id == uuid.UUID(analysis_id)))).scalar_one()
        assert analysis.status == "completed"
        assert analysis.ai_summary == "Adds a service module."

        finding_count = (await db.execute(select(func.count(Finding.id)))).scalar()
        assert finding_count == 6  # 3 from the rule engine + 3 from the (fake) AI

        categories = {f.category for f in (await db.execute(select(Finding))).scalars()}
        assert {"security", "missing_tests", "code_smell"} <= categories

        assert (await db.execute(select(func.count(RepoHealthScore.id)))).scalar() == 1

    # A GitHub check run was posted, and 47 < 50 means "success"
    assert len(github.check_runs) == 1
    assert github.check_runs[0]["conclusion"] == "success"


async def test_pipeline_marks_analysis_failed_when_github_errors(db_session_factory):
    from app.models.pr_models import PRAnalysis
    from app.tasks.analysis_tasks import _analyze_pr_async

    analysis_id, pr_id = await _seed(db_session_factory)

    with pytest.raises(RuntimeError, match="GitHub is down"):
        await _analyze_pr_async(
            analysis_id, pr_id, "tester/demo", 7, "token", github=FakeGitHub(fail=True), ai_engine=FakeAI()
        )

    async with db_session_factory() as db:
        analysis = (await db.execute(select(PRAnalysis).where(PRAnalysis.id == uuid.UUID(analysis_id)))).scalar_one()
        assert analysis.status == "failed"
        assert "GitHub is down" in analysis.error_message


async def test_duplicate_pr_numbers_are_rejected(db_session_factory):
    """The unique constraint stops two rows for the same PR (e.g. a webhook race)."""
    from sqlalchemy.exc import IntegrityError

    from app.models.pr_models import PullRequest

    _, pr_id = await _seed(db_session_factory)
    async with db_session_factory() as db:
        existing = (await db.execute(select(PullRequest).where(PullRequest.id == uuid.UUID(pr_id)))).scalar_one()
        db.add(
            PullRequest(
                repo_id=existing.repo_id, github_pr_number=existing.github_pr_number, title="dup",
                author_login="x", state="open", base_branch="main", head_branch="b",
                github_url="http://x", pr_created_at=datetime.now(timezone.utc),
            )
        )
        with pytest.raises(IntegrityError):
            await db.commit()
