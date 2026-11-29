// Shared TypeScript types matching the FastAPI response schemas

export interface User {
  id: string;
  github_id: string;
  username: string;
  email: string | null;
  avatar_url: string | null;
}

export interface Repository {
  id: string;
  github_repo_id: string;
  full_name: string;
  description: string | null;
  default_branch: string;
  language: string | null;
  is_private: boolean;
  webhook_active: boolean;
  last_synced_at: string | null;
}

export interface PullRequest {
  id: string;
  repo_id: string;
  github_pr_number: number;
  title: string;
  body: string | null;
  author_login: string;
  state: "open" | "closed" | "merged";
  base_branch: string;
  head_branch: string;
  additions: number;
  deletions: number;
  changed_files: number;
  github_url: string;
  pr_created_at: string;
  pr_merged_at: string | null;
}

export type Severity = "info" | "warning" | "error" | "critical";
export type FindingCategory =
  | "code_smell"
  | "security"
  | "performance"
  | "missing_tests"
  | "duplicate_logic"
  | "large_change"
  | "style";

export interface Finding {
  id: string;
  category: FindingCategory;
  severity: Severity;
  file_path: string | null;
  line_number: number | null;
  message: string;
  suggestion: string | null;
  tool: string | null;
}

export interface PRAnalysis {
  id: string;
  pr_id: string;
  status: "pending" | "running" | "completed" | "failed";
  risk_score: number | null;
  ai_summary: string | null;
  ai_risk_level: "low" | "medium" | "high" | "critical" | null;
  ai_suggestions: AISuggestion[] | null;
  summary_stats: Record<Severity, number> | null;
  analyzed_at: string | null;
  created_at: string;
  error_message?: string | null;
  findings: Finding[];
}

export interface AISuggestion {
  file: string;
  line: number;
  message: string;
  suggestion: string;
  severity: Severity;
}

export interface HealthScore {
  overall_score: number;
  pr_frequency: number | null;
  avg_pr_risk: number | null;
  bug_density: number | null;
  code_complexity: number | null;
  security_score: number | null;
  calculated_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
}

// ── Pull-request list / diff shapes (GET /repos/{id}/prs, /prs/{n}/diff) ───────

export interface LatestAnalysisSummary {
  id: string;
  status: "pending" | "running" | "completed" | "failed";
  risk_score: number | null;
  ai_risk_level: string | null;
  analyzed_at: string | null;
  /** critical+error → blocking, warning → warning, info → suggestion */
  finding_counts: { blocking: number; warning: number; suggestion: number };
}

export interface PullRequestResponse {
  id: string;
  github_pr_number: number;
  title: string;
  author_login: string;
  state: "open" | "closed" | "merged";
  base_branch: string;
  head_branch: string;
  additions: number;
  deletions: number;
  changed_files: number;
  github_url: string;
  pr_created_at: string;
  pr_merged_at: string | null;
  latest_analysis: LatestAnalysisSummary | null;
}

export interface DiffLine {
  type: "added" | "removed" | "context";
  old_line: number | null;
  new_line: number | null;
  content: string;
}
export interface DiffHunk { header: string; lines: DiffLine[] }
export interface DiffFile {
  path: string;
  old_path: string | null;
  status: "added" | "modified" | "deleted" | "renamed";
  language: string | null;
  additions: number;
  deletions: number;
  hunks: DiffHunk[];
}
export interface PRDiff { files: DiffFile[]; truncated: boolean }
