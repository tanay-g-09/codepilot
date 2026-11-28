"use client";

import { useState } from "react";
import { FileCode, ChevronDown, ChevronRight, Lightbulb } from "lucide-react";
import type { Finding, Severity } from "@/types";
import { cn, SEVERITY_COLORS, CATEGORY_LABELS } from "@/lib/utils";

interface FindingsListProps {
  findings: Finding[];
}

const SEVERITY_ORDER: Severity[] = ["critical", "error", "warning", "info"];

export function FindingsList({ findings }: FindingsListProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [filterSeverity, setFilterSeverity] = useState<Severity | "all">("all");

  const filtered =
    filterSeverity === "all"
      ? findings
      : findings.filter((f) => f.severity === filterSeverity);

  // Group by severity for display
  const grouped = SEVERITY_ORDER.reduce<Record<Severity, Finding[]>>(
    (acc, sev) => {
      acc[sev] = filtered.filter((f) => f.severity === sev);
      return acc;
    },
    { critical: [], error: [], warning: [], info: [] }
  );

  const toggle = (id: string) =>
    setExpandedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const countBySeverity = (sev: Severity) =>
    findings.filter((f) => f.severity === sev).length;

  return (
    <div>
      {/* Filter bar */}
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <button
          onClick={() => setFilterSeverity("all")}
          className={cn(
            "badge cursor-pointer",
            filterSeverity === "all"
              ? "bg-gray-800 text-white border-gray-800"
              : "bg-gray-100 text-gray-600 border-gray-200 hover:border-gray-300"
          )}
        >
          All ({findings.length})
        </button>
        {SEVERITY_ORDER.map((sev) => (
          <button
            key={sev}
            onClick={() => setFilterSeverity(sev)}
            className={cn(
              "badge cursor-pointer",
              filterSeverity === sev
                ? SEVERITY_COLORS[sev] + " ring-1 ring-offset-1"
                : "bg-gray-100 text-gray-600 border-gray-200 hover:border-gray-300"
            )}
          >
            {sev.charAt(0).toUpperCase() + sev.slice(1)} ({countBySeverity(sev)})
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <p className="text-center text-gray-400 py-8 text-sm">No findings match this filter.</p>
      ) : (
        <div className="space-y-3">
          {SEVERITY_ORDER.map((sev) =>
            grouped[sev].length === 0 ? null : (
              <div key={sev}>
                <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
                  {sev} · {grouped[sev].length}
                </h4>
                <div className="space-y-2">
                  {grouped[sev].map((finding) => (
                    <FindingRow
                      key={finding.id}
                      finding={finding}
                      expanded={expandedIds.has(finding.id)}
                      onToggle={() => toggle(finding.id)}
                    />
                  ))}
                </div>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

function FindingRow({
  finding,
  expanded,
  onToggle,
}: {
  finding: Finding;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <div className="card overflow-hidden">
      <button
        onClick={onToggle}
        className="w-full flex items-start gap-3 p-3 text-left hover:bg-gray-50 transition-colors"
      >
        <span className={cn("badge shrink-0 mt-0.5", SEVERITY_COLORS[finding.severity])}>
          {finding.severity}
        </span>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-gray-800 leading-snug">{finding.message}</p>
          <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
            <span className="badge bg-gray-50 text-gray-500 border-gray-200">
              {CATEGORY_LABELS[finding.category] ?? finding.category}
            </span>
            {finding.file_path && (
              <span className="flex items-center gap-1 font-mono truncate max-w-[240px]">
                <FileCode className="w-3 h-3 shrink-0" />
                {finding.file_path}
                {finding.line_number ? `:${finding.line_number}` : ""}
              </span>
            )}
            {finding.tool && (
              <span className="text-gray-300">via {finding.tool}</span>
            )}
          </div>
        </div>
        {expanded ? (
          <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" />
        ) : (
          <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
        )}
      </button>

      {expanded && finding.suggestion && (
        <div className="border-t border-gray-100 bg-blue-50 px-4 py-3 flex items-start gap-2">
          <Lightbulb className="w-4 h-4 text-blue-500 shrink-0 mt-0.5" />
          <p className="text-sm text-blue-800">{finding.suggestion}</p>
        </div>
      )}
    </div>
  );
}
