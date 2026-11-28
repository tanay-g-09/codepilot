"""
Unit tests for the rule engine.
No database, no network — pure function testing.
"""

from app.services.analyzer.diff_parser import DiffHunk, DiffLine, FileDiff
from app.services.analyzer.rule_engine import (
    check_console_log,
    check_hardcoded_secrets,
    check_large_diff,
    check_missing_tests,
    check_todo_fixme,
    run_rule_engine,
)


def make_file(path: str, added_lines: list[str], language: str = "python") -> FileDiff:
    """Helper: build a FileDiff with given added lines."""
    hunk = DiffHunk(old_start=1, old_lines_count=0, new_start=1, new_lines_count=len(added_lines))
    for i, content in enumerate(added_lines):
        hunk.lines.append(DiffLine(line_number=i + 1, content=content, line_type="added"))
    f = FileDiff(file_path=path, old_path=None, change_type="modified", language=language)
    f.hunks.append(hunk)
    return f


# ── Large diff ────────────────────────────────────────────────────────────────

def test_large_diff_over_1000():
    files = [make_file("app.py", ["x"] * 10)]
    findings = check_large_diff(files, additions=800, deletions=300)
    assert any(f.severity == "error" for f in findings)


def test_large_diff_over_500():
    files = [make_file("app.py", [])]
    findings = check_large_diff(files, additions=400, deletions=200)
    assert any(f.severity == "warning" for f in findings)


def test_small_diff_no_finding():
    files = [make_file("app.py", [])]
    findings = check_large_diff(files, additions=50, deletions=20)
    assert findings == []


def test_too_many_files():
    files = [make_file(f"file{i}.py", []) for i in range(25)]
    findings = check_large_diff(files, additions=10, deletions=5)
    assert any(f.category == "large_change" for f in findings)


# ── Missing tests ─────────────────────────────────────────────────────────────

def test_missing_tests_detected():
    files = [make_file("app/service.py", ["def foo(): pass"])]
    findings = check_missing_tests(files)
    assert len(findings) == 1
    assert findings[0].category == "missing_tests"


def test_no_missing_tests_when_test_file_present():
    files = [
        make_file("app/service.py", ["def foo(): pass"]),
        make_file("tests/test_service.py", ["def test_foo(): assert True"]),
    ]
    findings = check_missing_tests(files)
    assert findings == []


def test_only_test_files_no_warning():
    files = [make_file("tests/test_service.py", ["def test_foo(): pass"])]
    findings = check_missing_tests(files)
    assert findings == []


# ── Hardcoded secrets ─────────────────────────────────────────────────────────

def test_detects_hardcoded_password():
    files = [make_file("config.py", ['password = "supersecret123"'])]
    findings = check_hardcoded_secrets(files)
    assert len(findings) == 1
    assert findings[0].severity == "critical"


def test_detects_api_key():
    files = [make_file("config.py", ['api_key = "sk-abcdef1234567890abcdef"'])]
    findings = check_hardcoded_secrets(files)
    assert len(findings) >= 1


def test_no_false_positive_env_var():
    files = [make_file("config.py", ['api_key = os.environ["API_KEY"]'])]
    findings = check_hardcoded_secrets(files)
    assert findings == []


# ── TODO/FIXME ────────────────────────────────────────────────────────────────

def test_todo_detected():
    files = [make_file("app.py", ["# TODO: fix this later"])]
    findings = check_todo_fixme(files)
    assert len(findings) == 1
    assert findings[0].category == "code_smell"
    assert findings[0].severity == "info"


def test_fixme_detected():
    files = [make_file("app.py", ["# FIXME: broken edge case"])]
    findings = check_todo_fixme(files)
    assert len(findings) == 1


# ── Console log ───────────────────────────────────────────────────────────────

def test_console_log_detected_in_ts():
    files = [make_file("src/service.ts", ["console.log(data)"], language="typescript")]
    findings = check_console_log(files)
    assert len(findings) == 1
    assert findings[0].category == "code_smell"


def test_console_log_ignored_in_test_file():
    files = [make_file("src/service.test.ts", ["console.log(data)"], language="typescript")]
    findings = check_console_log(files)
    assert findings == []


def test_console_log_ignored_for_python():
    files = [make_file("app.py", ["console.log(data)"], language="python")]
    findings = check_console_log(files)
    assert findings == []


# ── Full pipeline ─────────────────────────────────────────────────────────────

def test_run_rule_engine_returns_combined():
    files = [
        make_file("app/service.py", [
            'password = "hardcoded"',
            "# TODO: clean this up",
            "def main(): pass",
        ]),
    ]
    findings = run_rule_engine(files, additions=10, deletions=2)
    categories = {f.category for f in findings}
    assert "security" in categories
    assert "code_smell" in categories
    assert "missing_tests" in categories
