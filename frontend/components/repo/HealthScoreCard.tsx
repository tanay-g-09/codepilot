"use client";

import { TrendingUp, TrendingDown, Minus } from "lucide-react";
import { LineChart, Line, ResponsiveContainer, Tooltip } from "recharts";
import type { HealthScore } from "@/types";
import { cn } from "@/lib/utils";

interface HealthScoreCardProps {
  scores: HealthScore[];
}

export function HealthScoreCard({ scores }: HealthScoreCardProps) {
  const latest = scores[0];
  const previous = scores[1];

  if (!latest) {
    return (
      <div className="card p-5 text-center text-gray-400 text-sm">
        No health data yet. Analysis required.
      </div>
    );
  }

  const delta = previous ? latest.overall_score - previous.overall_score : 0;
  const TrendIcon = delta > 1 ? TrendingUp : delta < -1 ? TrendingDown : Minus;
  const trendColor = delta > 1 ? "text-green-500" : delta < -1 ? "text-red-500" : "text-gray-400";

  const chartData = [...scores]
    .reverse()
    .map((s) => ({ score: Math.round(s.overall_score) }));

  const scoreColor =
    latest.overall_score >= 75
      ? "text-green-600"
      : latest.overall_score >= 50
      ? "text-yellow-600"
      : "text-red-600";

  const metrics = [
    { label: "PR Frequency", value: latest.pr_frequency?.toFixed(1), unit: "/wk" },
    { label: "Avg Risk", value: latest.avg_pr_risk?.toFixed(0), unit: "/100" },
    { label: "Security", value: latest.security_score?.toFixed(0), unit: "%" },
  ];

  return (
    <div className="card p-5">
      <div className="flex items-start justify-between mb-4">
        <div>
          <p className="text-sm text-gray-500 font-medium">Health Score</p>
          <div className="flex items-end gap-2 mt-1">
            <span className={cn("text-4xl font-bold", scoreColor)}>
              {Math.round(latest.overall_score)}
            </span>
            <span className="text-gray-400 text-sm mb-1">/ 100</span>
            <span className={cn("flex items-center gap-0.5 text-sm font-medium mb-1", trendColor)}>
              <TrendIcon className="w-4 h-4" />
              {Math.abs(delta).toFixed(1)}
            </span>
          </div>
        </div>

        {/* Sparkline */}
        {chartData.length > 1 && (
          <div className="w-24 h-12">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData}>
                <Line
                  type="monotone"
                  dataKey="score"
                  stroke="#6366f1"
                  strokeWidth={2}
                  dot={false}
                />
                <Tooltip
                  contentStyle={{ fontSize: 11 }}
                  formatter={(v: number) => [`${v}`, "Score"]}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Metric pills */}
      <div className="flex gap-3 flex-wrap">
        {metrics.map(({ label, value, unit }) => (
          <div key={label} className="text-center">
            <p className="text-xs text-gray-400">{label}</p>
            <p className="text-sm font-semibold text-gray-700">
              {value ?? "—"}
              {value ? <span className="text-gray-400 font-normal">{unit}</span> : null}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}
