"use client";

import { useEffect, useState } from "react";
import { BarChart3, ShieldAlert, GitPullRequest, Gauge } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Dropdown } from "@/components/ui/Field";
import { EmptyState, ErrorState, Spinner } from "@/components/ui/Feedback";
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
import { Avatar } from "@/components/ui/Avatar";
import { Table, Th, Td } from "@/components/ui/Table";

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
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader
        title="Insights"
        subtitle="Weekly activity, risk and contributor stats."
        actions={repos.length > 0 ? (
          <Dropdown
            label="Repository"
            value={repoId}
            onChange={setRepoId}
            options={repos.map((r) => ({ value: r.id, label: r.full_name }))}
            className="w-52"
          />
        ) : undefined}
      />

      {error ? (
        <Card><ErrorState message={error} /></Card>
      ) : loading ? (
        <div className="flex items-center justify-center py-20"><Spinner className="h-6 w-6" /></div>
      ) : repos.length === 0 ? (
        <Card><EmptyState icon={<BarChart3 className="h-6 w-6" />} title="No insights yet" description="Connect a repository first to see insights." /></Card>
      ) : (
        <>
          {weekly && (
            <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
              <StatCard icon={GitPullRequest} label="PRs this week" value={weekly.total_prs} />
              <StatCard icon={BarChart3} label="Analyzed" value={weekly.analyzed_prs} />
              <StatCard
                icon={Gauge}
                label="Avg risk"
                value={weekly.avg_risk_score ?? "—"}
                valueClass={weekly.avg_risk_score !== null ? riskColor(weekly.avg_risk_score) : ""}
              />
              <StatCard icon={ShieldAlert} label="Security findings" value={weekly.security_findings} />
            </div>
          )}

          <Card className="mb-6 p-5">
            <h2 className="mb-4 font-sans text-base font-semibold">Health score (last 30 days)</h2>
            {chartData.length < 2 ? (
              <p className="py-8 text-center text-sm text-muted">
                Not enough data yet. A new point is added every time a PR finishes analysis.
              </p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgb(var(--line))" />
                    <XAxis dataKey="day" tick={{ fontSize: 12, fill: "rgb(var(--muted))" }} stroke="rgb(var(--line))" />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: "rgb(var(--muted))" }} stroke="rgb(var(--line))" />
                    <Tooltip contentStyle={{ background: "rgb(var(--surface))", border: "1px solid rgb(var(--line))", borderRadius: 8, fontSize: 12 }} />
                    <Line type="monotone" dataKey="score" stroke="rgb(var(--primary))" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          <Card className="overflow-hidden">
            <h2 className="p-5 pb-3 font-sans text-base font-semibold">Contributors (last 30 days)</h2>
            {contributors.length === 0 ? (
              <p className="px-5 pb-6 text-sm text-muted">No pull requests in this period.</p>
            ) : (
              <Table>
                <thead>
                  <tr><Th>Author</Th><Th>PRs</Th><Th>Avg risk</Th><Th>Findings</Th></tr>
                </thead>
                <tbody>
                  {contributors.map((c) => (
                    <tr key={c.author_login}>
                      <Td><span className="flex items-center gap-2 font-medium"><Avatar login={c.author_login} size={22} />{c.author_login}</span></Td>
                      <Td>{c.pr_count}</Td>
                      <Td className={`font-semibold ${c.avg_risk_score !== null ? riskColor(c.avg_risk_score) : "text-muted"}`}>{c.avg_risk_score ?? "—"}</Td>
                      <Td>{c.total_findings}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            )}
          </Card>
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
    <Card className="p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-muted">
        <Icon className="h-4 w-4" />
        {label}
      </div>
      <p className={`mt-2 font-mono text-2xl font-bold ${valueClass}`}>{value}</p>
    </Card>
  );
}
