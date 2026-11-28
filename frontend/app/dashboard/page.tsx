"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, GitBranch, GitPullRequest, Plus, RefreshCw } from "lucide-react";
import type { Repository } from "@/types";
import { getToken, prsApi, reposApi } from "@/lib/api";
import { matchesStatusFilter, getPRStatus, lastActivity, type StatusFilter } from "@/lib/status";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Dropdown, SearchField } from "@/components/ui/Field";
import { Tabs } from "@/components/ui/Tabs";
import { EmptyState, ErrorState } from "@/components/ui/Feedback";
import { useToast } from "@/components/ui/Toast";
import { PRTable, PRTableSkeleton, type PRRow } from "@/components/pr/PRTable";
import { NoRepos } from "@/components/repo/NoRepos";
import { ConnectRepoModal } from "@/components/repo/ConnectRepoModal";

const PAGE_SIZE = 10;

export default function PullRequestsPage() {
  const toast = useToast();
  const [repos, setRepos] = useState<Repository[] | null>(null);
  const [rows, setRows] = useState<PRRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [connectOpen, setConnectOpen] = useState(false);

  const [query, setQuery] = useState("");
  const [repoFilter, setRepoFilter] = useState("all");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [page, setPage] = useState(1);

  // There is no "all pull requests" endpoint, so we load each connected repo's PRs and merge them here.
  const load = useCallback(async (silent = false) => {
    const token = getToken();
    if (!silent) { setLoading(true); setError(null); }
    try {
      const repoList = await reposApi.list(token);
      setRepos(repoList);
      const results = await Promise.allSettled(repoList.map((r) => prsApi.list(token, r.id)));
      const merged: PRRow[] = [];
      let failed = 0;
      results.forEach((res, i) => {
        if (res.status === "fulfilled") res.value.forEach((pr) => merged.push({ pr, repoId: repoList[i].id, repoName: repoList[i].full_name }));
        else failed++;
      });
      merged.sort((a, b) => +new Date(lastActivity(b.pr)) - +new Date(lastActivity(a.pr)));
      setRows(merged);
      if (failed && !silent) toast.error(`Couldn't load pull requests for ${failed} repositor${failed > 1 ? "ies" : "y"}.`);
    } catch (e) {
      if (!silent) setError(e instanceof Error ? e.message : "Failed to load pull requests.");
    } finally {
      if (!silent) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); }, [load]);

  // While something is being analyzed, quietly refresh until it finishes.
  const analyzing = rows.some((r) => getPRStatus(r.pr).kind === "analyzing");
  const loadRef = useRef(load);
  loadRef.current = load;
  useEffect(() => {
    if (!analyzing) return;
    const t = setInterval(() => loadRef.current(true), 5000);
    return () => clearInterval(t);
  }, [analyzing]);

  const counts = useMemo(() => {
    const scoped = rows.filter((r) => repoFilter === "all" || r.repoId === repoFilter);
    return {
      all: scoped.length,
      analyzing: scoped.filter((r) => matchesStatusFilter(r.pr, "analyzing")).length,
      findings: scoped.filter((r) => matchesStatusFilter(r.pr, "findings")).length,
      passed: scoped.filter((r) => matchesStatusFilter(r.pr, "passed")).length,
    };
  }, [rows, repoFilter]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(({ pr, repoId, repoName }) =>
      (repoFilter === "all" || repoId === repoFilter) &&
      matchesStatusFilter(pr, status) &&
      (!q || `${pr.title} ${pr.author_login} ${repoName} #${pr.github_pr_number}`.toLowerCase().includes(q))
    );
  }, [rows, query, repoFilter, status]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const visible = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  async function syncAll() {
    if (!repos?.length) return;
    setSyncing(true);
    const token = getToken();
    const res = await Promise.allSettled(repos.map((r) => prsApi.sync(token, r.id)));
    const added = res.reduce((n, r) => n + (r.status === "fulfilled" ? r.value.synced_count : 0), 0);
    const failed = res.filter((r) => r.status === "rejected").length;
    failed ? toast.error(`Sync failed for ${failed} repositor${failed > 1 ? "ies" : "y"}.`) : toast.success(`Synced from GitHub — ${added} new pull request${added === 1 ? "" : "s"}.`);
    await load(true);
    setSyncing(false);
  }

  const connectButton = <Button onClick={() => setConnectOpen(true)}><Plus className="h-4 w-4" />Connect Repository</Button>;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader title="Pull Requests" subtitle="AI-powered reviews for your repositories." actions={connectButton} />

      {error ? (
        <Card><ErrorState message={error} onRetry={() => load()} /></Card>
      ) : !loading && repos && repos.length === 0 ? (
        <Card><NoRepos onConnect={() => setConnectOpen(true)} /></Card>
      ) : (
        <>
          <div className="mb-5 flex flex-col gap-3 sm:flex-row">
            <Dropdown
              label="Filter by repository"
              value={repoFilter}
              onChange={(v) => { setRepoFilter(v); setPage(1); }}
              options={[{ value: "all", label: "All Repositories" }, ...(repos ?? []).map((r) => ({ value: r.id, label: r.full_name }))]}
              icon={<GitBranch className="h-4 w-4" />}
              className="sm:w-60"
            />
            <SearchField value={query} onChange={(v) => { setQuery(v); setPage(1); }} placeholder="Search PRs, authors, or titles…" className="flex-1" />
            <Button variant="secondary" onClick={syncAll} loading={syncing} disabled={loading || !repos?.length} aria-label="Sync pull requests from GitHub">
              {!syncing && <RefreshCw className="h-4 w-4" />}<span className="hidden sm:inline">Sync</span>
            </Button>
          </div>

          <Tabs
            label="Filter by analysis status"
            value={status}
            onChange={(k) => { setStatus(k); setPage(1); }}
            className="mb-4"
            items={[
              { key: "all", label: "All", count: counts.all },
              { key: "analyzing", label: "Analyzing", count: counts.analyzing },
              { key: "findings", label: "Findings", count: counts.findings },
              { key: "passed", label: "Passed", count: counts.passed },
            ]}
          />

          <Card className="overflow-hidden">
            {loading ? (
              <PRTableSkeleton />
            ) : visible.length === 0 ? (
              rows.length === 0 ? (
                <EmptyState
                  icon={<GitPullRequest className="h-6 w-6" />}
                  title="No pull requests yet"
                  description="Sync to import existing pull requests from GitHub. New ones appear automatically once your backend is reachable by GitHub webhooks."
                  action={<Button onClick={syncAll} loading={syncing}>{!syncing && <RefreshCw className="h-4 w-4" />}Sync from GitHub</Button>}
                />
              ) : (
                <EmptyState icon={<GitPullRequest className="h-6 w-6" />} title="No matching pull requests" description="Try a different search or filter." />
              )
            ) : (
              <PRTable rows={visible} />
            )}

            {!loading && filtered.length > PAGE_SIZE && (
              <nav aria-label="Pagination" className="flex items-center justify-between border-t border-line px-4 py-3 text-sm">
                <span className="text-muted">
                  {(current - 1) * PAGE_SIZE + 1}–{Math.min(current * PAGE_SIZE, filtered.length)} of {filtered.length}
                </span>
                <div className="flex items-center gap-2">
                  <Button variant="secondary" size="sm" disabled={current === 1} onClick={() => setPage(current - 1)}><ChevronLeft className="h-4 w-4" />Prev</Button>
                  <span className="px-1 text-muted">Page {current} of {pages}</span>
                  <Button variant="secondary" size="sm" disabled={current === pages} onClick={() => setPage(current + 1)}>Next<ChevronRight className="h-4 w-4" /></Button>
                </div>
              </nav>
            )}
          </Card>
        </>
      )}

      <ConnectRepoModal open={connectOpen} onClose={() => setConnectOpen(false)} onConnected={() => load()} />
    </div>
  );
}
