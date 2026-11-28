"""
Turns parsed diffs into the JSON shape the PR review screen renders.

Kept separate from the router so it is a pure function: easy to unit-test and
reusable. Each line carries BOTH its old and new line number (the parser only
stores the new one) so the UI can draw a two-column gutter like GitHub does.
"""

from typing import Any

from app.services.analyzer.diff_parser import FileDiff

# A single huge PR must not produce a multi-megabyte response / freeze the browser.
MAX_LINES_TOTAL = 6000


def diff_to_view(files: list[FileDiff], max_lines: int = MAX_LINES_TOTAL) -> dict[str, Any]:
    """Return {"files": [...], "truncated": bool}. Line budget is shared across files."""
    budget = max_lines
    truncated = False
    out_files: list[dict[str, Any]] = []

    for f in files:
        hunks_out: list[dict[str, Any]] = []
        for hunk in f.hunks:
            old_no, new_no = hunk.old_start, hunk.new_start
            lines_out: list[dict[str, Any]] = []
            for line in hunk.lines:
                if budget <= 0:
                    truncated = True
                    break
                if line.line_type == "added":
                    lines_out.append({"type": "added", "old_line": None, "new_line": new_no, "content": line.content})
                    new_no += 1
                elif line.line_type == "removed":
                    lines_out.append({"type": "removed", "old_line": old_no, "new_line": None, "content": line.content})
                    old_no += 1
                else:
                    lines_out.append({"type": "context", "old_line": old_no, "new_line": new_no, "content": line.content})
                    old_no += 1
                    new_no += 1
                budget -= 1
            hunks_out.append(
                {
                    "header": f"@@ -{hunk.old_start},{hunk.old_lines_count} +{hunk.new_start},{hunk.new_lines_count} @@",
                    "lines": lines_out,
                }
            )
            if truncated:
                break

        out_files.append(
            {
                "path": f.file_path,
                "old_path": f.old_path if f.old_path != f.file_path else None,
                "status": f.change_type,
                "language": f.language,
                # Counted from the parsed diff itself, so they always match the lines shown.
                "additions": len(f.added_lines),
                "deletions": len(f.removed_lines),
                "hunks": hunks_out,
            }
        )
        if truncated:
            break

    return {"files": out_files, "truncated": truncated}
