"use client";

import { Sparkles, TrendingUp, ShieldAlert, ThumbsUp } from "lucide-react";
import type { PRAnalysis } from "@/types";
import { cn, riskColor } from "@/lib/utils";

interface AISummaryPanelProps {
  analysis: PRAnalysis;
}

export function AISummaryPanel({ analysis }: AISummaryPanelProps) {
  const { ai_summary, ai_risk_level, ai_suggestions } = analysis;

  const riskLevelColor: Record<string, string> = {
    low: "text-green-600 bg-green-50 border-green-200",
    medium: "text-yellow-700 bg-yellow-50 border-yellow-200",
    high: "text-orange-600 bg-orange-50 border-orange-200",
    critical: "text-red-600 bg-red-50 border-red-200",
  };

  if (!ai_summary && !ai_suggestions?.length) {
    return (
      <div className="card p-5 text-center text-gray-400 text-sm">
        <Sparkles className="w-6 h-6 mx-auto mb-2 opacity-30" />
        AI review not available for this PR.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-indigo-50 flex items-center justify-center">
          <Sparkles className="w-4 h-4 text-indigo-500" />
        </div>
        <h3 className="font-semibold text-gray-900">AI Review</h3>
        {ai_risk_level && (
          <span className={cn("badge ml-auto", riskLevelColor[ai_risk_level] ?? "")}>
            {ai_risk_level.toUpperCase()} RISK
          </span>
        )}
      </div>

      {/* Summary */}
      {ai_summary && (
        <div className="card p-4 bg-indigo-50 border-indigo-100">
          <p className="text-sm text-indigo-900 leading-relaxed">{ai_summary}</p>
        </div>
      )}

      {/* Inline suggestions */}
      {ai_suggestions && ai_suggestions.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-gray-400" />
            <h4 className="text-sm font-semibold text-gray-700">
              Suggestions ({ai_suggestions.length})
            </h4>
          </div>
          <div className="space-y-2">
            {ai_suggestions.slice(0, 5).map((s, i) => (
              <div key={i} className="card p-3">
                <div className="flex items-start gap-2">
                  <span className="font-mono text-xs text-gray-400 shrink-0 mt-0.5">
                    {s.file}:{s.line}
                  </span>
                </div>
                <p className="text-sm text-gray-700 mt-1">{s.message}</p>
                {s.suggestion && (
                  <p className="text-sm text-indigo-700 mt-1.5 pl-2 border-l-2 border-indigo-200">
                    {s.suggestion}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
