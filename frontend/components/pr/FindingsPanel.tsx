"use client";

import { CheckCircle2, Lightbulb } from "lucide-react";
import { BUCKET_LABEL, BUCKET_ORDER, groupFindings, type Bucket } from "@/lib/findings";
import { CATEGORY_LABELS, cn } from "@/lib/utils";
import type { Finding } from "@/types";

const TONE: Record<Bucket, { badge: string; bar: string }> = {
  blocking: { badge: "border-danger/30 bg-danger-soft text-danger", bar: "bg-danger" },
  warning: { badge: "border-warn/30 bg-warn-soft text-warn", bar: "bg-warn" },
  suggestion: { badge: "border-success/30 bg-success-soft text-success", bar: "bg-success" },
};

export function FindingsPanel({ findings, onJump }: { findings: Finding[]; onJump: (f: Finding) => void }) {
  if (findings.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-12 text-center">
        <CheckCircle2 className="mb-3 h-9 w-9 text-success" aria-hidden />
        <p className="font-medium">No findings</p>
        <p className="mt-1 text-sm text-muted">This pull request looks good.</p>
      </div>
    );
  }
  const groups = groupFindings(findings);
  return (
    <div className="space-y-5 p-3">
      {BUCKET_ORDER.filter((b) => groups[b].length > 0).map((b) => (
        <section key={b} aria-label={`${BUCKET_LABEL[b]} findings`}>
          <h3 className="mb-2 flex items-center gap-2 px-1 font-sans text-xs font-semibold uppercase tracking-wide text-muted">
            <span className={cn("h-2 w-2 rounded-full", TONE[b].bar)} />{BUCKET_LABEL[b]} <span className="font-normal">({groups[b].length})</span>
          </h3>
          <ul className="space-y-2">
            {groups[b].map((f) => (
              <li key={f.id} className="rounded-lg border border-line bg-surface p-3 shadow-card">
                <div className="mb-1.5 flex flex-wrap items-center gap-2">
                  <span className={cn("rounded-full border px-2 py-0.5 text-[11px] font-medium", TONE[b].badge)}>{BUCKET_LABEL[b]}</span>
                  <span className="text-[11px] text-muted">{CATEGORY_LABELS[f.category] ?? f.category}</span>
                </div>
                <p className="text-sm font-medium leading-snug">{f.message}</p>
                {f.suggestion && (
                  <p className="mt-2 flex gap-1.5 border-l-2 border-primary/40 pl-2 text-[13px] leading-relaxed text-muted">
                    <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />{f.suggestion}
                  </p>
                )}
                {f.file_path && (
                  <button onClick={() => onJump(f)} className="mt-2 max-w-full truncate rounded font-mono text-[11px] text-primary hover:underline" title="Show in diff">
                    {f.file_path}{f.line_number != null ? `:${f.line_number}` : ""}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
