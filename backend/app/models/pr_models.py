"""
Pull request, analysis, finding, and health score models.
Kept in one file since they are tightly coupled.
"""

import uuid
from datetime import datetime

from sqlalchemy import (
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base

# ── Pull Request ──────────────────────────────────────────────────────────────

class PullRequest(Base):
    __tablename__ = "pull_requests"
    __table_args__ = (
        CheckConstraint("state IN ('open','closed','merged')", name="ck_pr_state"),
        # A PR number is unique inside one repository (prevents duplicate rows from webhook races)
        UniqueConstraint("repo_id", "github_pr_number", name="uq_pr_repo_number"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    repo_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    github_pr_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    body: Mapped[str | None] = mapped_column(Text, nullable=True)
    author_login: Mapped[str] = mapped_column(String(128), nullable=False)
    state: Mapped[str] = mapped_column(String(16), nullable=False, default="open")
    base_branch: Mapped[str] = mapped_column(String(256), nullable=False)
    head_branch: Mapped[str] = mapped_column(String(256), nullable=False)
    additions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    deletions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    changed_files: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    github_url: Mapped[str] = mapped_column(Text, nullable=False)
    head_sha: Mapped[str | None] = mapped_column(String(64), nullable=True)

    # Timestamps from GitHub
    pr_created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    pr_merged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    synced_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # ── Relationships ─────────────────────────────────────────────────────────
    repository: Mapped["Repository"] = relationship("Repository", back_populates="pull_requests")  # noqa: F821
    analyses: Mapped[list["PRAnalysis"]] = relationship(
        "PRAnalysis", back_populates="pull_request", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<PullRequest #{self.github_pr_number} state={self.state!r}>"


# ── PR Analysis ───────────────────────────────────────────────────────────────

class PRAnalysis(Base):
    __tablename__ = "pr_analyses"
    __table_args__ = (
        CheckConstraint(
            "status IN ('pending','running','completed','failed')", name="ck_analysis_status"
        ),
        CheckConstraint("risk_score BETWEEN 0 AND 100", name="ck_risk_score_range"),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    pr_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("pull_requests.id", ondelete="CASCADE"), nullable=False, index=True
    )
    # Nullable: may be triggered by webhook (no user session)
    user_id: Mapped[uuid.UUID | None] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    risk_score: Mapped[int | None] = mapped_column(Integer, nullable=True)

    # AI-generated content
    ai_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_suggestions: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    ai_risk_level: Mapped[str | None] = mapped_column(String(16), nullable=True)

    # Tool outputs (raw JSON for debugging)
    rule_findings: Mapped[dict | None] = mapped_column(JSONB, nullable=True)
    static_findings: Mapped[dict | None] = mapped_column(JSONB, nullable=True)

    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    analyzed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # ── Relationships ─────────────────────────────────────────────────────────
    pull_request: Mapped["PullRequest"] = relationship("PullRequest", back_populates="analyses")
    findings: Mapped[list["Finding"]] = relationship(
        "Finding", back_populates="analysis", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<PRAnalysis id={self.id} status={self.status!r} risk={self.risk_score}>"


# ── Finding ───────────────────────────────────────────────────────────────────

class Finding(Base):
    __tablename__ = "findings"
    __table_args__ = (
        CheckConstraint(
            "category IN ('code_smell','security','performance','missing_tests',"
            "'duplicate_logic','large_change','style')",
            name="ck_finding_category",
        ),
        CheckConstraint(
            "severity IN ('info','warning','error','critical')", name="ck_finding_severity"
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    analysis_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("pr_analyses.id", ondelete="CASCADE"), nullable=False, index=True
    )
    category: Mapped[str] = mapped_column(String(32), nullable=False)
    severity: Mapped[str] = mapped_column(String(16), nullable=False)
    file_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    line_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    suggestion: Mapped[str | None] = mapped_column(Text, nullable=True)
    # Which tool produced this finding: bandit | pylint | eslint | rule_engine | gemini
    tool: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # ── Relationships ─────────────────────────────────────────────────────────
    analysis: Mapped["PRAnalysis"] = relationship("PRAnalysis", back_populates="findings")

    def __repr__(self) -> str:
        return f"<Finding {self.category}/{self.severity} file={self.file_path!r}>"


# ── Repository Health Score ───────────────────────────────────────────────────

class RepoHealthScore(Base):
    __tablename__ = "repo_health_scores"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    repo_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("repositories.id", ondelete="CASCADE"), nullable=False, index=True
    )
    overall_score: Mapped[float] = mapped_column(Float, nullable=False)
    pr_frequency: Mapped[float | None] = mapped_column(Float, nullable=True)   # PRs per week
    avg_pr_risk: Mapped[float | None] = mapped_column(Float, nullable=True)
    bug_density: Mapped[float | None] = mapped_column(Float, nullable=True)
    code_complexity: Mapped[float | None] = mapped_column(Float, nullable=True)
    security_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    calculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # ── Relationships ─────────────────────────────────────────────────────────
    repository: Mapped["Repository"] = relationship("Repository", back_populates="health_scores")  # noqa: F821

    def __repr__(self) -> str:
        return f"<RepoHealthScore repo={self.repo_id} score={self.overall_score}>"
