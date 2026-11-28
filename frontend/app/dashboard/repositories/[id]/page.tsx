"use client";

import { useState, useEffect } from "react";
import { use } from "react";
import { ArrowLeft, RefreshCw, Loader2, GitPullRequest } from "lucide-react";
import type { Repository, HealthScore } from "@/types";
import { reposApi } from "@/lib/api";
import { HealthScoreCard } from "@/components/repo/HealthScoreCard";
import { PRCard } from "@/components/pr/PRCard";

// Extended PR type with latest_analysis summary
export interface LatestAnalysisSummary {
  id: string;
  status: string;
  risk_score: number | null;
  ai_risk_level: string | null;
  analyzed_at: string | null;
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

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export default function RepositoryDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") ?? "" : "";

  const [repo, setRepo] = useState<Repository | null>(null);
  const [prs, setPRs] = useState<PullRequestResponse[]>([]);
  const [healthScores, setHealthScores] = useState<HealthScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [stateFilter, setStateFilter] = useState<"all" | "open" | "merged" | "closed">("all");

  useEffect(() => {
    if (!token || !id) return;

    async function load() {
      try {
        const [repoData, healthData] = await Promise.all([
          reposApi.get(token, id),
          reposApi.getHealth(token, id),
        ]);
        setRepo(repoData);
        setHealthScores(healthData);
        await fetchPRs(stateFilter);
      } finally {
        setLoading(false);
      }
    }
    load();
    // Intentionally runs only when the repository (or token) changes — the PR filter
    // has its own handler (handleFilterChange) that fetches again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, token]);

  async function fetchPRs(state: string) {
    const url = `${API_BASE}/repos/${id}/prs${state !== "all" ? `?state=${state}` : ""}`;
    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data: PullRequestResponse[] = await res.json();
    setPRs(data);
  }

  async function handleSync() {
    setSyncing(true);
    try {
      await fetch(`${API_BASE}/repos/${id}/prs/sync`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      await fetchPRs(stateFilter);
    } finally {
      setSyncing(false);
    }
  }

  async function handleFilterChange(state: typeof stateFilter) {
    setStateFilter(state);
    await fetchPRs(state);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
      </div>
    );
  }

  const filterTabs: Array<{ key: typeof stateFilter; label: string }> = [
    { key: "all", label: "All" },
    { key: "open", label: "Open" },
    { key: "merged", label: "Merged" },
    { key: "closed", label: "Closed" },
  ];

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Back + header */}
      <div className="flex items-center gap-3 mb-6">
        <a href="/dashboard" className="text-gray-400 hover:text-gray-600 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </a>
        <div>
          <h1 className="text-xl font-bold text-gray-900">{repo?.full_name}</h1>
          {repo?.description && (
            <p className="text-sm text-gray-500">{repo.description}</p>
          )}
        </div>
      </div>

      {/* Health card */}
      {healthScores.length > 0 && (
        <div className="mb-6">
          <HealthScoreCard scores={healthScores} />
        </div>
      )}

      {/* PR list header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1">
          {filterTabs.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => handleFilterChange(key)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors ${
                stateFilter === key
                  ? "bg-white text-gray-900 shadow-sm"
                  : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button onClick={handleSync} disabled={syncing} className="btn-secondary">
          {syncing ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          Sync from GitHub
        </button>
      </div>

      {/* PR list */}
      {prs.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <GitPullRequest className="w-10 h-10 mx-auto mb-3 opacity-30" />
          <p>No pull requests found.</p>
          <p className="text-sm mt-1">Click &quot;Sync from GitHub&quot; to import existing PRs.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {prs.map((pr) => (
            <PRCard key={pr.id} pr={pr} repoId={id} />
          ))}
        </div>
      )}
    </div>
  );
}
