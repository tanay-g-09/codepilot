"""
Rule engine — fast, deterministic checks that don't require an LLM.
Each rule produces zero or more Finding-shaped dicts.
"""

import re
from dataclasses import dataclass
from typing import Any

from app.services.analyzer.diff_parser import FileDiff


@dataclass
class RuleFinding:
    """A finding produced by the rule engine."""
    category: str
    severity: str
    file_path: str | None
    line_number: int | None
    message: str
    suggestion: str | None
    tool: str = "rule_engine"

    def to_dict(self) -> dict[str, Any]:
        return {
            "category": self.category,
            "severity": self.severity,
            "file_path": self.file_path,
            "line_number": self.line_number,
            "message": self.message,
            "suggestion": self.suggestion,
            "tool": self.tool,
        }


# ── Individual rules ──────────────────────────────────────────────────────────

def check_large_diff(files: list[FileDiff], additions: int, deletions: int) -> list[RuleFinding]:
    """Flag PRs that change too many lines — correlated with review fatigue and bugs."""
    findings = []
    total = additions + deletions

    if total > 1000:
        findings.append(RuleFinding(
            category="large_change",
            severity="error",
            file_path=None,
            line_number=None,
            message=f"This PR changes {total} lines (+{additions}/-{deletions}). "
                    "Very large PRs are hard to review thoroughly.",
            suggestion="Consider breaking this into smaller, focused PRs targeting one concern each.",
        ))
    elif total > 500:
        findings.append(RuleFinding(
            category="large_change",
            severity="warning",
            file_path=None,
            line_number=None,
            message=f"This PR changes {total} lines (+{additions}/-{deletions}). "
                    "Large PRs increase review time and risk.",
            suggestion="If possible, split into smaller PRs.",
        ))

    if len(files) > 20:
        findings.append(RuleFinding(
            category="large_change",
            severity="warning",
            file_path=None,
            line_number=None,
            message=f"This PR touches {len(files)} files. "
                    "Wide-surface changes are harder to reason about atomically.",
            suggestion="Consider separating refactoring, feature, and config changes into separate PRs.",
        ))

    return findings


def check_missing_tests(files: list[FileDiff]) -> list[RuleFinding]:
    """Warn if source code was changed but no test files were added or modified."""
    _TEST_PATTERNS = re.compile(
        r"(test_|_test\.|spec\.|\.test\.|\.spec\.|__tests__)", re.IGNORECASE
    )
    _SOURCE_EXTENSIONS = {".py", ".js", ".ts", ".jsx", ".tsx", ".go", ".java", ".rb", ".rs"}

    has_source_changes = any(
        "." + f.file_path.rsplit(".", 1)[-1].lower() in _SOURCE_EXTENSIONS
        and not _TEST_PATTERNS.search(f.file_path)
        for f in files
        if "." in f.file_path
    )
    has_test_changes = any(_TEST_PATTERNS.search(f.file_path) for f in files)

    if has_source_changes and not has_test_changes:
        return [RuleFinding(
            category="missing_tests",
            severity="warning",
            file_path=None,
            line_number=None,
            message="Source files were modified but no test files were added or changed.",
            suggestion="Add or update tests to cover the new behaviour introduced by this PR.",
        )]
    return []


def check_hardcoded_secrets(files: list[FileDiff]) -> list[RuleFinding]:
    """Simple pattern matching for hardcoded secrets in added lines."""
    _SECRET_PATTERNS = [
        (re.compile(r'(?i)(password|passwd|pwd)\s*=\s*["\'][^"\']{4,}["\']'), "Hardcoded password"),
        (re.compile(r'(?i)(api_key|apikey|api_secret)\s*=\s*["\'][^"\']{8,}["\']'), "Hardcoded API key"),
        (re.compile(r'(?i)(secret_key|secret)\s*=\s*["\'][^"\']{8,}["\']'), "Hardcoded secret"),
        (re.compile(r'(?i)bearer\s+[a-zA-Z0-9\-_]{20,}'), "Hardcoded bearer token"),
        (re.compile(r'(?i)(aws_access_key_id|aws_secret_access_key)\s*=\s*["\'][^"\']+["\']'), "Hardcoded AWS credential"),
    ]

    findings = []
    for file in files:
        for line in file.added_lines:
            for pattern, label in _SECRET_PATTERNS:
                if pattern.search(line.content):
                    findings.append(RuleFinding(
                        category="security",
                        severity="critical",
                        file_path=file.file_path,
                        line_number=line.line_number,
                        message=f"{label} detected in added code.",
                        suggestion="Move secrets to environment variables or a secrets manager (e.g. AWS Secrets Manager, Vault).",
                    ))
    return findings


def check_todo_fixme(files: list[FileDiff]) -> list[RuleFinding]:
    """Flag TODO/FIXME/HACK comments added in this PR."""
    _PATTERN = re.compile(r"(?i)\b(TODO|FIXME|HACK|XXX)\b")
    findings = []
    for file in files:
        for line in file.added_lines:
            match = _PATTERN.search(line.content)
            if match:
                findings.append(RuleFinding(
                    category="code_smell",
                    severity="info",
                    file_path=file.file_path,
                    line_number=line.line_number,
                    message=f"{match.group(0)} comment added: {line.content.strip()[:120]}",
                    suggestion="Track this as a GitHub issue rather than a code comment so it doesn't get lost.",
                ))
    return findings


def check_duplicate_imports(files: list[FileDiff]) -> list[RuleFinding]:
    """Detect duplicate import statements within the same file's added lines."""
    findings = []
    _IMPORT_PATTERN = re.compile(r"^\s*(import |from .+ import )")

    for file in files:
        if file.language not in ("python", "javascript", "typescript"):
            continue
        seen_imports: set[str] = set()
        for line in file.added_lines:
            if _IMPORT_PATTERN.match(line.content):
                normalized = line.content.strip()
                if normalized in seen_imports:
                    findings.append(RuleFinding(
                        category="duplicate_logic",
                        severity="warning",
                        file_path=file.file_path,
                        line_number=line.line_number,
                        message=f"Duplicate import detected: `{normalized}`",
                        suggestion="Remove the duplicate import.",
                    ))
                seen_imports.add(normalized)
    return findings


def check_console_log(files: list[FileDiff]) -> list[RuleFinding]:
    """Flag console.log left in production JS/TS code."""
    _PATTERN = re.compile(r"\bconsole\.(log|debug|info|warn|error)\s*\(")
    findings = []
    for file in files:
        if file.language not in ("javascript", "typescript"):
            continue
        # Skip test files
        if re.search(r"(test|spec)", file.file_path, re.IGNORECASE):
            continue
        for line in file.added_lines:
            if _PATTERN.search(line.content):
                findings.append(RuleFinding(
                    category="code_smell",
                    severity="warning",
                    file_path=file.file_path,
                    line_number=line.line_number,
                    message="console.log statement left in production code.",
                    suggestion="Remove debug logging or replace with a structured logger.",
                ))
    return findings


# ── Main entry point ──────────────────────────────────────────────────────────

def run_rule_engine(
    files: list[FileDiff],
    additions: int,
    deletions: int,
) -> list[RuleFinding]:
    """Run all rules and return a combined list of findings."""
    findings: list[RuleFinding] = []
    findings.extend(check_large_diff(files, additions, deletions))
    findings.extend(check_missing_tests(files))
    findings.extend(check_hardcoded_secrets(files))
    findings.extend(check_todo_fixme(files))
    findings.extend(check_duplicate_imports(files))
    findings.extend(check_console_log(files))
    return findings
