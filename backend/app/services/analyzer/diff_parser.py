"""
Unified diff parser.
Converts a raw git diff string into structured FileDiff objects
that the rule engine and static analysis runner can work with.
"""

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


def parse_diff(raw_diff: str) -> list[FileDiff]:
    """
    Parse a unified diff string into a list of FileDiff objects.
    Handles added, modified, deleted, and renamed files.
    """
    files: list[FileDiff] = []
    current_file: FileDiff | None = None
    current_hunk: DiffHunk | None = None
    new_line_num = 0

    for line in raw_diff.splitlines():
        # ── New file header ───────────────────────────────────────────────────
        if line.startswith("diff --git "):
            if current_file:
                if current_hunk:
                    current_file.hunks.append(current_hunk)
                files.append(current_file)
            current_file = None
            current_hunk = None
            continue

        if line.startswith("--- "):
            old_path = line[4:].strip()
            old_path = old_path[2:] if old_path.startswith("a/") else old_path
            if current_file:
                current_file.old_path = None if old_path == "/dev/null" else old_path
            continue

        if line.startswith("+++ "):
            new_path = line[4:].strip()
            new_path = new_path[2:] if new_path.startswith("b/") else new_path

            if new_path == "/dev/null":
                # File deleted
                change_type = "deleted"
                file_path = current_file.old_path if current_file else "unknown"
            elif current_file and current_file.old_path and current_file.old_path != new_path:
                change_type = "renamed"
                file_path = new_path
            elif current_file and current_file.old_path is None:
                change_type = "added"
                file_path = new_path
            else:
                change_type = "modified"
                file_path = new_path

            current_file = FileDiff(
                file_path=file_path,
                old_path=current_file.old_path if current_file else None,
                change_type=change_type,
                language=_infer_language(file_path),
            )
            continue

        if line.startswith("@@ "):
            # Hunk header: @@ -old_start,old_count +new_start,new_count @@
            if current_hunk and current_file:
                current_file.hunks.append(current_hunk)
            parts = line.split(" ")
            new_info = parts[2].lstrip("+")
            new_parts = new_info.split(",")
            new_start = int(new_parts[0])
            new_count = int(new_parts[1]) if len(new_parts) > 1 else 1
            old_info = parts[1].lstrip("-")
            old_parts = old_info.split(",")
            old_start = int(old_parts[0])
            old_count = int(old_parts[1]) if len(old_parts) > 1 else 1
            new_line_num = new_start
            current_hunk = DiffHunk(
                old_start=old_start,
                old_lines_count=old_count,
                new_start=new_start,
                new_lines_count=new_count,
            )
            continue

        if current_hunk is None:
            continue

        if line.startswith("+") and not line.startswith("+++"):
            current_hunk.lines.append(
                DiffLine(line_number=new_line_num, content=line[1:], line_type="added")
            )
            new_line_num += 1

        elif line.startswith("-") and not line.startswith("---"):
            current_hunk.lines.append(
                DiffLine(line_number=None, content=line[1:], line_type="removed")
            )

        else:
            # Context line
            current_hunk.lines.append(
                DiffLine(line_number=new_line_num, content=line[1:] if line.startswith(" ") else line, line_type="context")
            )
            new_line_num += 1

    # Flush last file/hunk
    if current_file:
        if current_hunk:
            current_file.hunks.append(current_hunk)
        files.append(current_file)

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
