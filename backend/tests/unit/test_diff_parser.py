"""Unit tests for the unified diff parser."""

from app.services.analyzer.diff_parser import parse_diff, truncate_diff

SAMPLE_DIFF = """\
diff --git a/app/service.py b/app/service.py
--- a/app/service.py
+++ b/app/service.py
@@ -1,5 +1,8 @@
 import os
+import logging

 def main():
-    print("hello")
+    logger = logging.getLogger(__name__)
+    logger.info("hello")
+    return True
"""

NEW_FILE_DIFF = """\
diff --git a/app/new_module.py b/app/new_module.py
--- /dev/null
+++ b/app/new_module.py
@@ -0,0 +1,3 @@
+def new_function():
+    pass
"""

DELETED_FILE_DIFF = """\
diff --git a/app/old.py b/app/old.py
--- a/app/old.py
+++ /dev/null
@@ -1,2 +0,0 @@
-def old():
-    pass
"""


def test_parse_modified_file():
    files = parse_diff(SAMPLE_DIFF)
    assert len(files) == 1
    f = files[0]
    assert f.file_path == "app/service.py"
    assert f.change_type == "modified"
    assert f.language == "python"


def test_added_lines_count():
    files = parse_diff(SAMPLE_DIFF)
    added = files[0].added_lines
    # import logging + logger = ... + logger.info(...) + return True = 4
    assert len(added) == 4
    assert any("logging" in ln.content for ln in added)


def test_removed_lines_count():
    files = parse_diff(SAMPLE_DIFF)
    removed = files[0].removed_lines
    assert len(removed) == 1
    assert 'print("hello")' in removed[0].content


def test_new_file_detected():
    files = parse_diff(NEW_FILE_DIFF)
    assert len(files) == 1
    assert files[0].file_path == "app/new_module.py"
    assert files[0].change_type == "added"
    assert files[0].old_path is None
    assert files[0].language == "python"


def test_deleted_file_detected():
    files = parse_diff(DELETED_FILE_DIFF)
    assert len(files) == 1
    assert files[0].change_type == "deleted"
    assert files[0].file_path == "app/old.py"


def test_empty_diff_returns_empty_list():
    assert parse_diff("") == []


def test_total_changes():
    files = parse_diff(SAMPLE_DIFF)
    # 4 added + 1 removed = 5 total
    assert files[0].total_changes == 5


def test_truncate_diff_within_limit():
    result, truncated = truncate_diff(SAMPLE_DIFF, max_lines=100)
    assert not truncated
    assert result == SAMPLE_DIFF


def test_truncate_diff_hits_limit():
    # Build a diff with 10 added lines
    big_diff = SAMPLE_DIFF + "\n".join(f"+line {i}" for i in range(20))
    result, truncated = truncate_diff(big_diff, max_lines=5)
    assert truncated
    assert "truncated" in result


def test_language_inference():
    files = parse_diff(SAMPLE_DIFF)
    assert files[0].language == "python"


def test_removed_sql_comment_is_content_not_a_header():
    diff = (
        "diff --git a/q.sql b/q.sql\n--- a/q.sql\n+++ b/q.sql\n"
        "@@ -1,2 +1,1 @@\n--- old comment\n select 1;\n"
    )
    files = parse_diff(diff)
    assert len(files) == 1
    assert files[0].file_path == "q.sql"
    assert [ln.content for ln in files[0].removed_lines] == ["-- old comment"]


def test_pure_rename_and_binary_files_are_reported():
    diff = (
        "diff --git a/old.py b/new.py\nsimilarity index 100%\nrename from old.py\nrename to new.py\n"
        "diff --git a/logo.png b/logo.png\nBinary files a/logo.png and b/logo.png differ\n"
    )
    files = parse_diff(diff)
    assert [(f.file_path, f.change_type) for f in files] == [("new.py", "renamed"), ("logo.png", "modified")]
    assert files[0].old_path == "old.py"


def test_multiple_hunks_and_no_newline_marker():
    diff = (
        "diff --git a/a.py b/a.py\n--- a/a.py\n+++ b/a.py\n"
        "@@ -1,2 +1,2 @@\n-x\n+y\n z\n\\ No newline at end of file\n"
        "@@ -10 +10,2 @@\n w\n+extra\n"
    )
    f = parse_diff(diff)[0]
    assert len(f.hunks) == 2
    assert f.hunks[1].old_start == 10 and f.hunks[1].new_lines_count == 2
    assert len(f.added_lines) == 2 and len(f.removed_lines) == 1


# ── diff_to_view (what the PR review screen receives) ─────────────────────────

def test_diff_view_numbers_both_sides_and_counts():
    from app.services.analyzer.diff_view import diff_to_view

    view = diff_to_view(parse_diff(SAMPLE_DIFF))
    f = view["files"][0]
    assert (f["path"], f["status"], f["additions"], f["deletions"]) == ("app/service.py", "modified", 4, 1)
    lines = f["hunks"][0]["lines"]
    assert lines[0] == {"type": "context", "old_line": 1, "new_line": 1, "content": "import os"}
    assert lines[1]["type"] == "added" and lines[1]["old_line"] is None and lines[1]["new_line"] == 2
    removed = next(ln for ln in lines if ln["type"] == "removed")
    assert removed["old_line"] == 4 and removed["new_line"] is None
    assert view["truncated"] is False


def test_diff_view_truncates_big_diffs():
    from app.services.analyzer.diff_view import diff_to_view

    view = diff_to_view(parse_diff(SAMPLE_DIFF), max_lines=3)
    assert view["truncated"] is True
    assert sum(len(h["lines"]) for h in view["files"][0]["hunks"]) == 3
