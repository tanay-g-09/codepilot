"""
GitHub API service.
Wraps PyGithub and raw httpx calls for everything CodePilot needs:
  - Fetching repos, PRs, diffs
  - Registering and deleting webhooks
  - Posting Check Runs
"""

import logging
from dataclasses import dataclass
from typing import Any

import httpx
from github import Github, GithubException
from github.PullRequest import PullRequest as GithubPR
from github.Repository import Repository as GithubRepo

from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


@dataclass
class PRData:
    """Normalised PR data fetched from GitHub."""
    number: int
    title: str
    body: str | None
    author_login: str
    state: str
    base_branch: str
    head_branch: str
    additions: int
    deletions: int
    changed_files: int
    github_url: str
    head_sha: str
    created_at: Any
    merged_at: Any | None


@dataclass
class RepoData:
    """Normalised repository data."""
    github_id: str
    full_name: str
    description: str | None
    default_branch: str
    language: str | None
    is_private: bool


class GitHubService:
    """All GitHub API interactions for a given user token."""

    def __init__(self, access_token: str) -> None:
        self._token = access_token
        self._client = Github(access_token)

    # ── Repository ────────────────────────────────────────────────────────────

    def get_user_repos(self) -> list[RepoData]:
        """List repositories the authenticated user has access to."""
        try:
            repos = self._client.get_user().get_repos(type="all", sort="updated")
            return [self._normalise_repo(r) for r in repos]
        except GithubException as exc:
            logger.error("GitHub API error fetching repos: %s", exc)
            raise

    def get_repo(self, full_name: str) -> RepoData:
        """Fetch metadata for a single repository by full name (owner/repo)."""
        try:
            repo = self._client.get_repo(full_name)
            return self._normalise_repo(repo)
        except GithubException as exc:
            logger.error("GitHub API error fetching repo %s: %s", full_name, exc)
            raise

    # ── Pull Requests ─────────────────────────────────────────────────────────

    def get_pull_requests(
        self, full_name: str, state: str = "all", limit: int = 100
    ) -> list[PRData]:
        """Fetch pull requests for a repository."""
        try:
            repo = self._client.get_repo(full_name)
            prs = repo.get_pulls(state=state, sort="updated", direction="desc")
            result = []
            for i, pr in enumerate(prs):
                if i >= limit:
                    break
                result.append(self._normalise_pr(pr))
            return result
        except GithubException as exc:
            logger.error("GitHub API error fetching PRs for %s: %s", full_name, exc)
            raise

    def get_pr_diff(self, full_name: str, pr_number: int) -> str:
        """
        Fetch the unified diff for a pull request.
        Uses raw httpx because PyGithub doesn't expose the diff endpoint cleanly.
        """
        url = f"https://api.github.com/repos/{full_name}/pulls/{pr_number}"
        headers = {
            "Authorization": f"token {self._token}",
            "Accept": "application/vnd.github.v3.diff",
        }
        try:
            with httpx.Client(timeout=30) as client:
                response = client.get(url, headers=headers)
                response.raise_for_status()
                return response.text
        except httpx.HTTPError as exc:
            logger.error("Error fetching diff for PR #%d in %s: %s", pr_number, full_name, exc)
            raise

    # ── Webhooks ──────────────────────────────────────────────────────────────

    def register_webhook(self, full_name: str, callback_url: str, secret: str) -> str:
        """
        Register a webhook on a GitHub repo.
        Returns the webhook ID (needed for later deletion).
        """
        try:
            repo = self._client.get_repo(full_name)
            hook = repo.create_hook(
                name="web",
                config={
                    "url": callback_url,
                    "content_type": "json",
                    "secret": secret,
                    "insecure_ssl": "0",
                },
                events=["pull_request", "push"],
                active=True,
            )
            logger.info("Registered webhook %d on %s", hook.id, full_name)
            return str(hook.id)
        except GithubException as exc:
            logger.error("Error registering webhook on %s: %s", full_name, exc)
            raise

    def delete_webhook(self, full_name: str, webhook_id: str) -> None:
        """Remove a previously registered webhook."""
        try:
            repo = self._client.get_repo(full_name)
            hook = repo.get_hook(int(webhook_id))
            hook.delete()
            logger.info("Deleted webhook %s from %s", webhook_id, full_name)
        except GithubException as exc:
            logger.warning("Could not delete webhook %s from %s: %s", webhook_id, full_name, exc)

    # ── Check Runs ────────────────────────────────────────────────────────────

    def post_check_run(
        self,
        full_name: str,
        head_sha: str,
        title: str,
        summary: str,
        conclusion: str,  # "success" | "failure" | "neutral"
        details: str = "",
    ) -> None:
        """
        Post a GitHub Check Run to the PR head commit.
        This shows as a ✓ or ✗ status check on the PR.
        """
        url = f"https://api.github.com/repos/{full_name}/check-runs"
        headers = {
            "Authorization": f"token {self._token}",
            "Accept": "application/vnd.github.v3+json",
        }
        payload = {
            "name": "CodePilot AI Review",
            "head_sha": head_sha,
            "status": "completed",
            "conclusion": conclusion,
            "output": {
                "title": title,
                "summary": summary,
                "text": details,
            },
        }
        try:
            with httpx.Client(timeout=15) as client:
                response = client.post(url, json=payload, headers=headers)
                response.raise_for_status()
                logger.info("Posted check run to %s @ %s", full_name, head_sha[:8])
        except httpx.HTTPError as exc:
            logger.error("Error posting check run: %s", exc)
            # Don't raise — check run failure shouldn't fail the whole analysis

    # ── Normalisers ───────────────────────────────────────────────────────────

    @staticmethod
    def _normalise_repo(repo: GithubRepo) -> RepoData:
        return RepoData(
            github_id=str(repo.id),
            full_name=repo.full_name,
            description=repo.description,
            default_branch=repo.default_branch or "main",
            language=repo.language,
            is_private=repo.private,
        )

    @staticmethod
    def _normalise_pr(pr: GithubPR) -> PRData:
        state = "merged" if pr.merged else pr.state
        return PRData(
            number=pr.number,
            title=pr.title,
            body=pr.body,
            author_login=pr.user.login if pr.user else "unknown",
            state=state,
            base_branch=pr.base.ref,
            head_branch=pr.head.ref,
            additions=pr.additions,
            deletions=pr.deletions,
            changed_files=pr.changed_files,
            github_url=pr.html_url,
            head_sha=pr.head.sha,
            created_at=pr.created_at,
            merged_at=pr.merged_at,
        )
