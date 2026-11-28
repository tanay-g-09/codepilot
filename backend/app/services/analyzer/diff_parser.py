"""
Unified diff parser.
Converts a raw git diff string into structured FileDiff objects
that the rule engine and static analysis runner can work with.
"""

import re
from dataclasses import dataclass, field


@dataclass
class DiffLine:
    """A single line in a diff hunk."""
    line_number: int | None   # line number in the new file (None for removed lines)
    content: str              # raw line text (includes leading +/-/ )
    line_type: str            # "added" | "removed" | "context"


@dataclass
class DiffHunk:
    """A contiguous block of changes within a file."""
    old_start: int
    old_lines_count: int
    new_start: int
    new_lines_count: int
    lines: list[DiffLine] = field(default_factory=list)


@dataclass
class FileDiff:
    """All changes to a single file in the PR."""
    file_path: str            # path in the new version (or old if deleted)
    old_path: str | None      # set when file is renamed
    change_type: str          # "added" | "modified" | "deleted" | "renamed"
    language: str | None      # inferred from extension
    hunks: list[DiffHunk] = field(default_factory=list)

    @property
    def added_lines(self) -> list[DiffLine]:
        return [ln for h in self.hunks for ln in h.lines if ln.line_type == "added"]

    @property
    def removed_lines(self) -> list[DiffLine]:
        return [ln for h in self.hunks for ln in h.lines if ln.line_type == "removed"]

    @property
    def total_changes(self) -> int:
        return len(self.added_lines) + len(self.removed_lines)


# Map file extensions to language labels
_EXT_TO_LANG: dict[str, str] = {
    ".py": "python",
    ".js": "javascript",
    ".ts": "typescript",
    ".jsx": "javascript",
    ".tsx": "typescript",
    ".go": "go",
    ".java": "java",
    ".rb": "ruby",
    ".rs": "rust",
    ".cs": "csharp",
    ".cpp": "cpp",
    ".c": "c",
    ".sh": "shell",
    ".yml": "yaml",
    ".yaml": "yaml",
    ".json": "json",
    ".sql": "sql",
    ".md": "markdown",
}


def _infer_language(path: str) -> str | None:
    ext = "." + path.rsplit(".", 1)[-1].lower() if "." in path else ""
    return _EXT_TO_LANG.get(ext)


def _strip_prefix(path: str, prefix: str) -> str:
    return path[len(prefix):] if path.startswith(prefix) else path


def parse_diff(raw_diff: str) -> list[FileDiff]:
    """
    Parse a unified diff string into a list of FileDiff objects.

    A FileDiff is created as soon as a `diff --git` header is seen, so binary files and
    pure renames (which have no ---/+++ lines) are still reported. The extended header
    lines (`new file mode`, `deleted file mode`, `rename from/to`) and the ---/+++ lines
    then refine its change_type.

    ---/+++ lines are only treated as headers BEFORE the first hunk of a file; inside a
    hunk, a removed line such as `-- comment` (which looks like `--- comment`) is content.
    """
    files: list[FileDiff] = []
    current_file: FileDiff | None = None
    current_hunk: DiffHunk | None = None
    new_line_num = 0

    def flush_hunk() -> None:
        nonlocal current_hunk
        if current_hunk is not None and current_file is not None:
            current_file.hunks.append(current_hunk)
        current_hunk = None

    for line in raw_diff.splitlines():
        # ── New file header ───────────────────────────────────────────────────
        if line.startswith("diff --git "):
            flush_hunk()
            rest = line[len("diff --git "):]
            old_path, new_path = rest, rest
            if rest.startswith("a/") and " b/" in rest:
                old_part, new_part = rest[2:].split(" b/", 1)
                old_path, new_path = old_part, new_part
            current_file = FileDiff(
                file_path=new_path,
                old_path=old_path,
                change_type="modified",
                language=_infer_language(new_path),
            )
            files.append(current_file)
            continue

        if current_file is None:
            continue

        # ── Header section (before the first @@ of this file) ─────────────────
        if current_hunk is None and not line.startswith("@@ "):
            if line.startswith("new file mode"):
                current_file.change_type = "added"
                current_file.old_path = None
            elif line.startswith("deleted file mode"):
                current_file.change_type = "deleted"
            elif line.startswith("rename from "):
                current_file.change_type = "renamed"
                current_file.old_path = line[len("rename from "):]
            elif line.startswith("rename to "):
                current_file.change_type = "renamed"
                current_file.file_path = line[len("rename to "):]
                current_file.language = _infer_language(current_file.file_path)
            elif line.startswith("--- "):
                old = _strip_prefix(line[4:].strip(), "a/")
                if old == "/dev/null":
                    current_file.change_type = "added"
                    current_file.old_path = None
            elif line.startswith("+++ "):
                new = _strip_prefix(line[4:].strip(), "b/")
                if new == "/dev/null":
                    current_file.change_type = "deleted"
                    current_file.file_path = current_file.old_path or current_file.file_path
                else:
                    current_file.file_path = new
                    current_file.language = _infer_language(new)
            continue

        # ── Hunk header: @@ -old_start,old_count +new_start,new_count @@ ──────
        if line.startswith("@@ "):
            flush_hunk()
            match = re.match(r"@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@", line)
            if not match:
                continue
            old_start = int(match.group(1))
            old_count = int(match.group(2)) if match.group(2) is not None else 1
            new_start = int(match.group(3))
            new_count = int(match.group(4)) if match.group(4) is not None else 1
            new_line_num = new_start
            current_hunk = DiffHunk(
                old_start=old_start,
                old_lines_count=old_count,
                new_start=new_start,
                new_lines_count=new_count,
            )
            continue

        # ── Hunk body ─────────────────────────────────────────────────────────
        if line.startswith("\\"):  # "\ No newline at end of file"
            continue
        if line.startswith("+"):
            current_hunk.lines.append(DiffLine(line_number=new_line_num, content=line[1:], line_type="added"))
            new_line_num += 1
        elif line.startswith("-"):
            current_hunk.lines.append(DiffLine(line_number=None, content=line[1:], line_type="removed"))
        else:
            content = line[1:] if line.startswith(" ") else line
            current_hunk.lines.append(DiffLine(line_number=new_line_num, content=content, line_type="context"))
            new_line_num += 1

    flush_hunk()
    return files


def truncate_diff(raw_diff: str, max_lines: int = 500) -> tuple[str, bool]:
    """
    Truncate a diff to max_lines added/removed lines.
    Returns (truncated_diff, was_truncated).
    """
    lines = raw_diff.splitlines(keepends=True)
    change_count = 0
    output_lines = []
    for line in lines:
        output_lines.append(line)
        if line.startswith(("+", "-")) and not line.startswith(("+++", "---")):
            change_count += 1
        if change_count >= max_lines:
            output_lines.append(
                f"\n[... diff truncated at {max_lines} changed lines for context window ...]\n"
            )
            return "".join(output_lines), True
    return "".join(output_lines), False
