"use client";

import { Sparkles } from "lucide-react";
import type { PRAnalysis } from "@/types";
import { cn } from "@/lib/utils";
import { RiskGauge } from "@/components/charts/RiskGauge";
import { Badge } from "@/components/ui/Badge";

const RISK_TONE: Record<string, string> = {
  low: "border-success/30 bg-success-soft text-success",
  medium: "border-warn/30 bg-warn-soft text-warn",
  high: "border-danger/30 bg-danger-soft text-danger",
  critical: "border-danger/30 bg-danger-soft text-danger",
};

export function AISummaryPanel({ analysis }: { analysis: PRAnalysis }) {
  const { ai_summary, ai_risk_level, ai_suggestions, risk_score } = analysis;

  if (!ai_summary && !ai_suggestions?.length && risk_score == null) {
    return (
      <div className="p-6 text-center text-sm text-muted">
        <Sparkles className="mx-auto mb-2 h-6 w-6 opacity-40" />
        AI review not available for this PR.
      </div>
    );
  }

  return (
    <div className="space-y-4 p-4">
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-soft text-primary"><Sparkles className="h-4 w-4" /></span>
        <h3 className="font-sans text-sm font-semibold">AI Summary</h3>
        {ai_risk_level && <Badge className={cn("ml-auto uppercase", RISK_TONE[ai_risk_level])}>{ai_risk_level} risk</Badge>}
      </div>

      {risk_score != null && <div className="flex justify-center"><RiskGauge score={risk_score} size="sm" /></div>}

      {ai_summary && <p className="rounded-lg bg-primary-soft p-3 text-sm leading-relaxed">{ai_summary}</p>}

      {ai_suggestions && ai_suggestions.length > 0 && (
        <div>
          <h4 className="mb-2 font-sans text-xs font-semibold uppercase tracking-wide text-muted">AI suggestions ({ai_suggestions.length})</h4>
          <ul className="space-y-2">
            {ai_suggestions.slice(0, 5).map((s, i) => (
              <li key={i} className="rounded-lg border border-line p-3 text-sm">
                <span className="font-mono text-xs text-muted">{s.file}:{s.line}</span>
                <p className="mt-1">{s.message}</p>
                {s.suggestion && <p className="mt-1.5 border-l-2 border-primary/40 pl-2 text-muted">{s.suggestion}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
