import type { Finding, Severity } from "@/types";

/** The three groups shown in the UI. critical+error → blocking, warning → warning, info → suggestion. */
export type Bucket = "blocking" | "warning" | "suggestion";

export const BUCKET_ORDER: Bucket[] = ["blocking", "warning", "suggestion"];
export const BUCKET_LABEL: Record<Bucket, string> = { blocking: "Blocking", warning: "Warning", suggestion: "Suggestion" };

export function bucketOf(severity: Severity): Bucket {
  if (severity === "critical" || severity === "error") return "blocking";
  if (severity === "warning") return "warning";
  return "suggestion";
}

export function groupFindings(findings: Finding[]): Record<Bucket, Finding[]> {
  const out: Record<Bucket, Finding[]> = { blocking: [], warning: [], suggestion: [] };
  findings.forEach((f) => out[bucketOf(f.severity)].push(f));
  return out;
}

/** Strongest bucket for a list of findings (used to colour markers). */
export function worstBucket(findings: Finding[]): Bucket | null {
  for (const b of BUCKET_ORDER) if (findings.some((f) => bucketOf(f.severity) === b)) return b;
  return null;
}
