import type { PullRequestResponse } from "@/types";

/**
 * How a PR is presented in the UI. Derived from the latest analysis:
 *  - analyzing : analysis pending/running
 *  - blocking  : at least one critical/error finding
 *  - findings  : only warnings/suggestions
 *  - passed    : analysis finished with no findings
 *  - failed    : analysis crashed (worker/GitHub problem)
 *  - none      : never analyzed
 */
export type PRStatus =
  | { kind: "passed"; label: string }
  | { kind: "findings"; label: string }
  | { kind: "blocking"; label: string }
  | { kind: "analyzing"; label: string }
  | { kind: "failed"; label: string }
  | { kind: "none"; label: string };

export type StatusFilter = "all" | "analyzing" | "findings" | "passed";

export function getPRStatus(pr: Pick<PullRequestResponse, "latest_analysis">): PRStatus {
  const a = pr.latest_analysis;
  if (!a) return { kind: "none", label: "Not analyzed" };
  if (a.status === "pending" || a.status === "running") return { kind: "analyzing", label: "Analyzing…" };
  if (a.status === "failed") return { kind: "failed", label: "Failed" };

  const { blocking, warning, suggestion } = a.finding_counts ?? { blocking: 0, warning: 0, suggestion: 0 };
  if (blocking > 0) return { kind: "blocking", label: `Blocking (${blocking})` };
  const rest = warning + suggestion;
  if (rest > 0) return { kind: "findings", label: `Findings (${rest})` };
  return { kind: "passed", label: "Passed" };
}

/** "Findings" tab shows every PR that has findings, including blocking ones. */
export function matchesStatusFilter(pr: Pick<PullRequestResponse, "latest_analysis">, f: StatusFilter): boolean {
  if (f === "all") return true;
  const k = getPRStatus(pr).kind;
  if (f === "findings") return k === "findings" || k === "blocking";
  return k === f;
}

/** The backend has no `updated_at` for PRs, so "Updated" is the most recent known event. */
export function lastActivity(pr: PullRequestResponse): string {
  const times = [pr.pr_created_at, pr.pr_merged_at, pr.latest_analysis?.analyzed_at].filter(Boolean) as string[];
  return times.reduce((a, b) => (new Date(a) > new Date(b) ? a : b));
}
