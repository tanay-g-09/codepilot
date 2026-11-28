"""Export all models so Alembic autogenerate can discover them."""

from app.models.pr_models import Finding, PRAnalysis, PullRequest, RepoHealthScore
from app.models.repository import Repository
from app.models.user import User

__all__ = [
    "User",
    "Repository",
    "PullRequest",
    "PRAnalysis",
    "Finding",
    "RepoHealthScore",
]
