"use client";

import { useState, useEffect } from "react";
import { Plus, GitBranch, Lock, Globe, Webhook, Loader2, AlertCircle } from "lucide-react";
import type { Repository } from "@/types";
import { reposApi } from "@/lib/api";
import { cn } from "@/lib/utils";

export default function DashboardPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [newRepoName, setNewRepoName] = useState("");

  // In a real app, pull token from cookie/context. Using localStorage for demo.
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") ?? "" : "";

  useEffect(() => {
    if (!token) return;
    reposApi.list(token)
      .then(setRepos)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [token]);

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    if (!newRepoName.trim()) return;
    setConnecting(true);
    try {
      const repo = await reposApi.connect(token, newRepoName.trim());
      setRepos((prev) => [repo, ...prev]);
      setNewRepoName("");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to connect repository.");
    } finally {
      setConnecting(false);
    }
  }

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Repositories</h1>
          <p className="text-gray-500 text-sm mt-1">
            Connect GitHub repositories to start automated PR analysis.
          </p>
        </div>
      </div>

      {/* Connect form */}
      <form onSubmit={handleConnect} className="card p-4 mb-8 flex gap-3">
        <input
          type="text"
          placeholder="owner/repository-name"
          value={newRepoName}
          onChange={(e) => setNewRepoName(e.target.value)}
          className="flex-1 px-3 py-2 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button type="submit" disabled={connecting} className="btn-primary">
          {connecting ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Plus className="w-4 h-4" />
          )}
          Connect repo
        </button>
      </form>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 p-3 mb-6 rounded-lg bg-red-50 text-red-700 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {/* Repository list */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
        </div>
      ) : repos.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <GitBranch className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p>No repositories connected yet.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {repos.map((repo) => (
            <RepoCard key={repo.id} repo={repo} />
          ))}
        </div>
      )}
    </div>
  );
}

function RepoCard({ repo }: { repo: Repository }) {
  return (
    <a
      href={`/dashboard/repositories/${repo.id}`}
      className="card p-5 flex items-start justify-between hover:border-indigo-300 transition-colors group"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-lg bg-gray-100 flex items-center justify-center shrink-0">
          <GitBranch className="w-4 h-4 text-gray-500" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="font-semibold text-gray-900 group-hover:text-indigo-600 transition-colors">
              {repo.full_name}
            </span>
            {repo.is_private ? (
              <span className="badge bg-gray-100 text-gray-600 border-gray-200">
                <Lock className="w-3 h-3" /> Private
              </span>
            ) : (
              <span className="badge bg-green-50 text-green-700 border-green-200">
                <Globe className="w-3 h-3" /> Public
              </span>
            )}
          </div>
          {repo.description && (
            <p className="text-sm text-gray-500 mt-0.5 line-clamp-1">{repo.description}</p>
          )}
          <div className="flex items-center gap-4 mt-2 text-xs text-gray-400">
            {repo.language && <span>{repo.language}</span>}
            <span>Branch: {repo.default_branch}</span>
          </div>
        </div>
      </div>

      <div className={cn(
        "flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full",
        repo.webhook_active
          ? "bg-green-50 text-green-700"
          : "bg-gray-100 text-gray-500"
      )}>
        <Webhook className="w-3 h-3" />
        {repo.webhook_active ? "Webhook active" : "No webhook"}
      </div>
    </a>
  );
}
