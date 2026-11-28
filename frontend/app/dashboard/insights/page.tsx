"use client";

import { useEffect, useState } from "react";
import { AlertCircle, BarChart3, Loader2, ShieldAlert, GitPullRequest, Gauge } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Repository } from "@/types";
import {
  insightsApi,
  reposApi,
  type ContributorStat,
  type TrendPoint,
  type WeeklyDigest,
} from "@/lib/api";
import { riskColor } from "@/lib/utils";

export default function InsightsPage() {
  const [repos, setRepos] = useState<Repository[]>([]);
  const [repoId, setRepoId] = useState<string>("");
  const [weekly, setWeekly] = useState<WeeklyDigest | null>(null);
  const [contributors, setContributors] = useState<ContributorStat[]>([]);
  const [trends, setTrends] = useState<TrendPoint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Step 1: load the list of connected repositories.
  useEffect(() => {
    const token = localStorage.getItem("access_token") ?? "";
    reposApi
      .list(token)
      .then((list) => {
        setRepos(list);
        if (list.length > 0) setRepoId(list[0].id);
        else setLoading(false);
      })
      .catch((e: Error) => {
        setError(e.message);
        setLoading(false);
      });
  }, []);

  // Step 2: whenever the selected repository changes, load its insights.
  useEffect(() => {
    if (!repoId) return;
    const token = localStorage.getItem("access_token") ?? "";
    setLoading(true);
    setError(null);
    Promise.all([
      insightsApi.weekly(token, repoId),
      insightsApi.contributors(token, repoId),
      insightsApi.trends(token, repoId),
    ])
      .then(([w, c, t]) => {
        setWeekly(w);
        setContributors(c);
        setTrends(t);
      })
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, [repoId]);

  const chartData = trends.map((t) => ({
    day: new Date(t.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    score: Math.round(t.overall_score),
  }));

  return (
    <div className="p-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-8 flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Insights</h1>
          <p className="text-gray-500 text-sm mt-1">Weekly activity, risk and contributor stats.</p>
        </div>
        {repos.length > 0 && (
          <select
            value={repoId}
            onChange={(e) => setRepoId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {repos.map((r) => (
              <option key={r.id} value={r.id}>
                {r.full_name}
              </option>
            ))}
          </select>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 mb-6 rounded-lg bg-red-50 text-red-700 text-sm">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
        </div>
      ) : repos.length === 0 ? (
        <div className="text-center py-20 text-gray-400">
          <BarChart3 className="w-10 h-10 mx-auto mb-3 opacity-40" />
          <p>Connect a repository first to see insights.</p>
        </div>
      ) : (
        <>
          {/* Last 7 days */}
          {weekly && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              <StatCard icon={GitPullRequest} label="PRs this week" value={weekly.total_prs} />
              <StatCard icon={BarChart3} label="Analyzed" value={weekly.analyzed_prs} />
              <StatCard
                icon={Gauge}
                label="Avg risk"
                value={weekly.avg_risk_score ?? "—"}
                valueClass={weekly.avg_risk_score !== null ? riskColor(weekly.avg_risk_score) : ""}
              />
              <StatCard
                icon={ShieldAlert}
                label="Security findings"
                value={weekly.security_findings}
              />
            </div>
          )}

          {/* Health trend */}
          <div className="card p-5 mb-8">
            <h2 className="font-semibold text-gray-900 mb-4">Health score (last 30 days)</h2>
            {chartData.length < 2 ? (
              <p className="text-sm text-gray-400 py-8 text-center">
                Not enough data yet. A new point is added every time a PR finishes analysis.
              </p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="score" stroke="#6366f1" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Contributors */}
          <div className="card overflow-hidden">
            <h2 className="font-semibold text-gray-900 p-5 pb-3">Contributors (last 30 days)</h2>
            {contributors.length === 0 ? (
              <p className="text-sm text-gray-400 px-5 pb-6">No pull requests in this period.</p>
            ) : (
              <table className="w-full text-sm">
                <thead className="text-left text-gray-400 text-xs uppercase">
                  <tr>
                    <th className="px-5 py-2 font-medium">Author</th>
                    <th className="px-5 py-2 font-medium">PRs</th>
                    <th className="px-5 py-2 font-medium">Avg risk</th>
                    <th className="px-5 py-2 font-medium">Findings</th>
                  </tr>
                </thead>
                <tbody>
                  {contributors.map((c) => (
                    <tr key={c.author_login} className="border-t border-gray-100">
                      <td className="px-5 py-3 font-medium text-gray-800">{c.author_login}</td>
                      <td className="px-5 py-3">{c.pr_count}</td>
                      <td className={`px-5 py-3 font-semibold ${c.avg_risk_score !== null ? riskColor(c.avg_risk_score) : "text-gray-400"}`}>
                        {c.avg_risk_score ?? "—"}
                      </td>
                      <td className="px-5 py-3">{c.total_findings}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  valueClass = "",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  valueClass?: string;
}) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 text-gray-400 text-xs font-medium">
        <Icon className="w-4 h-4" />
        {label}
      </div>
      <p className={`text-2xl font-bold mt-2 text-gray-900 ${valueClass}`}>{value}</p>
    </div>
  );
}
