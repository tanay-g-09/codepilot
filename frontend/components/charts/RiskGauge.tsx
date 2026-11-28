"use client";

import { cn, riskBgColor, riskColor, riskLabel } from "@/lib/utils";

interface RiskGaugeProps {
  score: number;          // 0–100
  size?: "sm" | "md" | "lg";
}

export function RiskGauge({ score, size = "md" }: RiskGaugeProps) {
  const radius = size === "lg" ? 52 : size === "md" ? 40 : 28;
  const stroke = size === "lg" ? 9 : size === "md" ? 7 : 5;
  const viewBox = (radius + stroke) * 2;
  const circumference = 2 * Math.PI * radius;
  // Use 75% of the circle (270°) for the gauge arc
  const arcLength = circumference * 0.75;
  const filled = arcLength * (score / 100);
  const gap = arcLength - filled;

  const textSize = size === "lg" ? "text-3xl" : size === "md" ? "text-2xl" : "text-base";
  const labelSize = size === "lg" ? "text-sm" : "text-xs";

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative" style={{ width: viewBox, height: viewBox }}>
        <svg
          viewBox={`0 0 ${viewBox} ${viewBox}`}
          className="rotate-[135deg]"
          width={viewBox}
          height={viewBox}
        >
          {/* Track */}
          <circle
            cx={viewBox / 2}
            cy={viewBox / 2}
            r={radius}
            fill="none"
            stroke="#e5e7eb"
            strokeWidth={stroke}
            strokeDasharray={`${arcLength} ${circumference - arcLength}`}
            strokeLinecap="round"
          />
          {/* Fill */}
          <circle
            cx={viewBox / 2}
            cy={viewBox / 2}
            r={radius}
            fill="none"
            className={cn(
              score >= 75 ? "stroke-red-500" :
              score >= 50 ? "stroke-orange-500" :
              score >= 25 ? "stroke-yellow-400" :
              "stroke-green-500"
            )}
            strokeWidth={stroke}
            strokeDasharray={`${filled} ${gap} ${circumference - arcLength}`}
            strokeLinecap="round"
            style={{ transition: "stroke-dasharray 0.6s ease" }}
          />
        </svg>
        {/* Score text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center -rotate-0">
          <span className={cn("font-bold leading-none", textSize, riskColor(score))}>
            {score}
          </span>
          <span className={cn("text-gray-400 font-medium mt-0.5", labelSize)}>/ 100</span>
        </div>
      </div>
      <span className={cn("font-semibold text-sm", riskColor(score))}>
        {riskLabel(score)} Risk
      </span>
    </div>
  );
}
