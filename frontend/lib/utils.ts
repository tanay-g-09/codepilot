import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/** Return a Tailwind colour class for a given risk score 0–100. */
export function riskColor(score: number): string {
  if (score >= 50) return "text-danger";
  if (score >= 25) return "text-warn";
  return "text-success";
}

export function riskBgColor(score: number): string {
  if (score >= 50) return "bg-danger";
  if (score >= 25) return "bg-warn";
  return "bg-success";
}

export function riskLabel(score: number): string {
  if (score >= 75) return "Critical";
  if (score >= 50) return "High";
  if (score >= 25) return "Medium";
  return "Low";
}

/** Category icon/label map. */
export const CATEGORY_LABELS: Record<string, string> = {
  code_smell: "Code Smell",
  security: "Security",
  performance: "Performance",
  missing_tests: "Missing Tests",
  duplicate_logic: "Duplicate Logic",
  large_change: "Large Change",
  style: "Style",
};

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}
