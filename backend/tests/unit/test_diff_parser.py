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
    # File path is correctly captured
    assert files[0].file_path == "app/new_module.py"
    assert files[0].language == "python"


def test_deleted_file_detected():
    files = parse_diff(DELETED_FILE_DIFF)
    assert len(files) == 1
    assert files[0].change_type == "deleted"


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
