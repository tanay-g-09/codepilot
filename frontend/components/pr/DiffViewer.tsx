"use client";

import { Fragment, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";
import { BUCKET_LABEL, bucketOf, worstBucket, type Bucket } from "@/lib/findings";
import type { DiffFile, Finding } from "@/types";
import { IconButton } from "@/components/ui/Button";

const MARK_TONE: Record<Bucket, string> = {
  blocking: "border-danger/40 bg-danger-soft text-danger",
  warning: "border-warn/40 bg-warn-soft text-warn",
  suggestion: "border-line bg-subtle text-muted",
};

/** Unified diff for one file: old/new line numbers, green/red lines, inline finding notes, horizontal scroll for long lines. */
export function DiffViewer({ file, findings }: { file: DiffFile; findings: Finding[] }) {
  const [copied, setCopied] = useState(false);
  const byLine = new Map<number, Finding[]>();
  findings.forEach((f) => { if (f.line_number != null) byLine.set(f.line_number, [...(byLine.get(f.line_number) ?? []), f]); });
  const fileLevel = findings.filter((f) => f.line_number == null);

  async function copyPath() {
    try { await navigator.clipboard.writeText(file.path); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* clipboard blocked */ }
  }

  return (
    <div className="min-w-0">
      <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-surface px-4 py-2.5">
        <span className="min-w-0 flex-1 truncate font-mono text-sm font-medium" title={file.path}>{file.path}</span>
        {file.old_path && <span className="hidden truncate font-mono text-xs text-muted sm:inline">← {file.old_path}</span>}
        <span className="shrink-0 font-mono text-xs"><span className="text-success">+{file.additions}</span> <span className="text-danger">−{file.deletions}</span></span>
        <IconButton label={copied ? "Copied" : "Copy file path"} onClick={copyPath} className="h-7 w-7">
          {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
        </IconButton>
      </div>

      {fileLevel.length > 0 && (
        <ul className="space-y-1 border-b border-line p-3">
          {fileLevel.map((f) => (
            <li key={f.id} className={cn("rounded-md border px-2.5 py-1.5 text-xs", MARK_TONE[bucketOf(f.severity)])}>{f.message}</li>
          ))}
        </ul>
      )}

      {file.hunks.length === 0 ? (
        <p className="p-6 text-sm text-muted">No line changes to show{file.status === "renamed" ? " (renamed only)" : " (binary or empty file)"}.</p>
      ) : (
        <div className="overflow-x-auto scroll-thin">
          <table className="w-full min-w-max border-collapse font-mono text-[12.5px] leading-5">
            <tbody>
              {file.hunks.map((h, hi) => (
                <HunkRows key={hi} header={h.header} lines={h.lines} byLine={byLine} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function HunkRows({ header, lines, byLine }: { header: string; lines: DiffFile["hunks"][number]["lines"]; byLine: Map<number, Finding[]> }) {
  return (
    <>
      <tr className="bg-subtle text-muted">
        <td colSpan={4} className="px-3 py-1 text-[11px]">{header}</td>
      </tr>
      {lines.map((l, i) => {
        const here = l.new_line != null ? byLine.get(l.new_line) : undefined;
        const mark = here ? worstBucket(here) : null;
        const bg = l.type === "added" ? "bg-diff-add" : l.type === "removed" ? "bg-diff-rem" : "";
        return (
          <Fragment key={i}>
            <tr id={l.new_line != null ? `diff-line-${l.new_line}` : undefined} className={cn(bg, mark === "blocking" && "outline outline-1 -outline-offset-1 outline-danger/40")}>
              <td className="w-12 select-none border-r border-line/60 px-2 text-right text-muted/80">{l.old_line ?? ""}</td>
              <td className="w-12 select-none border-r border-line/60 px-2 text-right text-muted/80">{l.new_line ?? ""}</td>
              <td className={cn("w-5 select-none px-1 text-center", l.type === "added" ? "text-success" : l.type === "removed" ? "text-danger" : "text-muted/60")}>
                {l.type === "added" ? "+" : l.type === "removed" ? "−" : ""}
              </td>
              <td className="whitespace-pre pr-6">{l.content || " "}</td>
            </tr>
            {here && here.map((f) => (
              <tr key={f.id}>
                <td colSpan={4} className="px-3 py-1.5 font-sans">
                  <div className={cn("sticky left-24 w-fit max-w-[22rem] whitespace-normal rounded-md border px-2.5 py-1.5 text-xs", MARK_TONE[bucketOf(f.severity)])}>
                    <span className="font-semibold">{BUCKET_LABEL[bucketOf(f.severity)]}:</span> {f.message}
                  </div>
                </td>
              </tr>
            ))}
          </Fragment>
        );
      })}
    </>
  );
}
