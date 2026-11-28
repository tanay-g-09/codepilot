import { FilePlus2, FileMinus2, FilePen, FileSymlink } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DiffFile } from "@/types";
import type { Bucket } from "@/lib/findings";

const ICON = { added: FilePlus2, deleted: FileMinus2, modified: FilePen, renamed: FileSymlink };
const ICON_TONE = { added: "text-success", deleted: "text-danger", modified: "text-muted", renamed: "text-muted" };
export const DOT: Record<Bucket, string> = { blocking: "bg-danger", warning: "bg-warn", suggestion: "bg-muted" };

export function ChangedFiles({ files, selected, onSelect, markers }: {
  files: DiffFile[]; selected: string | null; onSelect: (path: string) => void; markers: Record<string, Bucket | null>;
}) {
  return (
    <ul aria-label="Changed files" className="p-2">
      {files.map((f) => {
        const Icon = ICON[f.status] ?? FilePen;
        const slash = f.path.lastIndexOf("/");
        const name = f.path.slice(slash + 1);
        const dir = slash >= 0 ? f.path.slice(0, slash + 1) : "";
        const active = f.path === selected;
        const marker = markers[f.path];
        return (
          <li key={f.path}>
            <button
              onClick={() => onSelect(f.path)}
              aria-current={active ? "true" : undefined}
              title={f.path}
              className={cn(
                "flex w-full items-start gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors",
                active ? "border-primary/30 bg-primary-soft" : "border-transparent hover:bg-subtle"
              )}
            >
              <Icon className={cn("mt-0.5 h-4 w-4 shrink-0", ICON_TONE[f.status])} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-mono text-xs font-medium">{name}</span>
                {dir && <span className="block truncate font-mono text-[11px] text-muted">{dir}</span>}
                <span className="mt-0.5 block font-mono text-[11px]"><span className="text-success">+{f.additions}</span> <span className="text-danger">−{f.deletions}</span></span>
              </span>
              {marker && <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", DOT[marker])} title={`Has ${marker} findings`} />}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
