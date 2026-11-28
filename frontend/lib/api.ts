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

export { APIError };
