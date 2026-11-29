/**
 * Typed API client for the CodePilot FastAPI backend.
 * All methods throw on non-2xx responses with a structured error.
 */

import type {
  Repository,
  PRAnalysis,
  HealthScore,
  TokenResponse,
  User,
  PullRequestResponse,
  PRDiff,
} from "@/types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

class APIError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
    this.name = "APIError";
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });

  // Signed-in request rejected: the token expired or is invalid. Clear it and go sign in again.
  if (res.status === 401 && token && typeof window !== "undefined") {
    try {
      localStorage.removeItem("access_token");
      localStorage.removeItem("user");
    } catch { /* storage unavailable */ }
    window.location.replace("/login?expired=1");
    return new Promise<T>(() => {}); // the page is navigating away; never resolve
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new APIError(res.status, body.detail ?? body.error ?? res.statusText);
  }

  // 204 No Content
  if (res.status === 204) return undefined as T;

  return res.json();
}

// ── Auth ──────────────────────────────────────────────────────────────────────

export const authApi = {
  exchangeCode: (code: string): Promise<TokenResponse> =>
    request("/auth/github", {
      method: "POST",
      body: JSON.stringify({ code }),
    }),

  getMe: (token: string): Promise<User> =>
    request("/auth/me", {}, token),
};

// ── Repositories ──────────────────────────────────────────────────────────────

export const reposApi = {
  list: (token: string): Promise<Repository[]> =>
    request("/repos", {}, token),

  connect: (token: string, full_name: string): Promise<Repository> =>
    request("/repos", { method: "POST", body: JSON.stringify({ full_name }) }, token),

  get: (token: string, repoId: string): Promise<Repository> =>
    request(`/repos/${repoId}`, {}, token),

  disconnect: (token: string, repoId: string): Promise<void> =>
    request(`/repos/${repoId}`, { method: "DELETE" }, token),

  getHealth: (token: string, repoId: string): Promise<HealthScore[]> =>
    request(`/repos/${repoId}/health`, {}, token),
};

// ── Pull requests ─────────────────────────────────────────────────────────────

export const prsApi = {
  list: (token: string, repoId: string, opts: { state?: string; limit?: number } = {}): Promise<PullRequestResponse[]> => {
    const q = new URLSearchParams();
    if (opts.state && opts.state !== "all") q.set("state", opts.state);
    q.set("limit", String(opts.limit ?? 100));
    return request(`/repos/${repoId}/prs?${q}`, {}, token);
  },

  get: (token: string, repoId: string, prNumber: string | number): Promise<PullRequestResponse> =>
    request(`/repos/${repoId}/prs/${prNumber}`, {}, token),

  diff: (token: string, repoId: string, prNumber: string | number): Promise<PRDiff> =>
    request(`/repos/${repoId}/prs/${prNumber}/diff`, {}, token),

  sync: (token: string, repoId: string): Promise<{ synced_count: number; total_fetched: number }> =>
    request(`/repos/${repoId}/prs/sync`, { method: "POST" }, token),
};

// ── Analyses ──────────────────────────────────────────────────────────────────

export const analysesApi = {
  get: (token: string, analysisId: string): Promise<PRAnalysis> =>
    request(`/analyses/${analysisId}`, {}, token),

  triggerManual: (token: string, prId: string): Promise<{ analysis_id: string; status: string }> =>
    request(`/analyses/trigger/${prId}`, { method: "POST" }, token),
};

// ── Insights ──────────────────────────────────────────────────────────────────

export interface WeeklyDigest {
  week_start: string;
  total_prs: number;
  analyzed_prs: number;
  avg_risk_score: number | null;
  critical_findings: number;
  security_findings: number;
  top_authors: { login: string; pr_count: number }[];
}

export interface ContributorStat {
  author_login: string;
  pr_count: number;
  avg_risk_score: number | null;
  total_findings: number;
}

export interface TrendPoint {
  date: string;
  overall_score: number;
  avg_pr_risk: number | null;
  pr_frequency: number | null;
}

export const insightsApi = {
  weekly: (token: string, repoId: string): Promise<WeeklyDigest> =>
    request(`/repos/${repoId}/insights/weekly`, {}, token),

  contributors: (token: string, repoId: string): Promise<ContributorStat[]> =>
    request(`/repos/${repoId}/insights/contributors`, {}, token),

  trends: (token: string, repoId: string): Promise<TrendPoint[]> =>
    request(`/repos/${repoId}/insights/trends`, {}, token),
};

/** The signed-in user's JWT (empty string when signed out / during server rendering). */
export function getToken(): string {
  try {
    return typeof window !== "undefined" ? localStorage.getItem("access_token") ?? "" : "";
  } catch {
    return "";
  }
}

export { APIError };
