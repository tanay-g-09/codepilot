"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, GitPullRequest, RefreshCw } from "lucide-react";
import type { HealthScore, PullRequestResponse, Repository } from "@/types";
import { getToken, prsApi, reposApi } from "@/lib/api";
import { PageHeader } from "@/components/layout/PageHeader";
import { HealthScoreCard } from "@/components/repo/HealthScoreCard";
import { PRTable, PRTableSkeleton } from "@/components/pr/PRTable";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { EmptyState, ErrorState } from "@/components/ui/Feedback";
import { Tabs } from "@/components/ui/Tabs";
import { useToast } from "@/components/ui/Toast";

type StateFilter = "all" | "open" | "merged" | "closed";

export default function RepositoryDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const toast = useToast();
  const [repo, setRepo] = useState<Repository | null>(null);
  const [prs, setPRs] = useState<PullRequestResponse[] | null>(null);
  const [health, setHealth] = useState<HealthScore[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [filter, setFilter] = useState<StateFilter>("all");

  const loadPRs = useCallback(async (state: StateFilter) => {
    setPRs(await prsApi.list(getToken(), id, { state }));
  }, [id]);

  const load = useCallback(async () => {
    setError(null);
    const token = getToken();
    try {
      const [r, h] = await Promise.all([reposApi.get(token, id), reposApi.getHealth(token, id)]);
      setRepo(r);
      setHealth(h);
      await loadPRs("all");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load repository.");
    }
  }, [id, loadPRs]);

  useEffect(() => { load(); }, [load]);

  async function changeFilter(next: StateFilter) {
    setFilter(next);
    setPRs(null);
    try { await loadPRs(next); } catch (e) { toast.error(e instanceof Error ? e.message : "Failed to load pull requests."); setPRs([]); }
  }

  async function sync() {
    setSyncing(true);
    try {
      const r = await prsApi.sync(getToken(), id);
      toast.success(`Synced — ${r.synced_count} new pull request${r.synced_count === 1 ? "" : "s"}.`);
      await loadPRs(filter);
      setRepo(await reposApi.get(getToken(), id));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Sync failed.");
    } finally { setSyncing(false); }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader
        back={<Link href="/dashboard/repositories" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink"><ArrowLeft className="h-4 w-4" />Back to Repositories</Link>}
        title={<span className="break-all">{repo?.full_name ?? "Repository"}</span>}
        subtitle={repo?.description ?? undefined}
        actions={<Button variant="secondary" onClick={sync} loading={syncing}>{!syncing && <RefreshCw className="h-4 w-4" />}Sync from GitHub</Button>}
      />

      {error ? (
        <Card><ErrorState message={error} onRetry={load} /></Card>
      ) : (
        <>
          {health.length > 0 && <div className="mb-6"><HealthScoreCard scores={health} /></div>}

          <Tabs
            label="Filter by pull request state"
            value={filter}
            onChange={changeFilter}
            className="mb-4"
            items={[{ key: "all", label: "All" }, { key: "open", label: "Open" }, { key: "merged", label: "Merged" }, { key: "closed", label: "Closed" }]}
          />
          <Card className="overflow-hidden">
            {prs === null ? <PRTableSkeleton /> : prs.length === 0 ? (
              <EmptyState icon={<GitPullRequest className="h-6 w-6" />} title="No pull requests found" description='Click "Sync from GitHub" to import existing pull requests.' />
            ) : (
              <PRTable rows={prs.map((pr) => ({ pr, repoId: id, repoName: repo?.full_name ?? "" }))} />
            )}
          </Card>
        </>
      )}
    </div>
  );
}
