"use client";

import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, ExternalLink, FileCode2, GitBranch, MessageSquare, RefreshCw, Sparkles, TriangleAlert } from "lucide-react";
import type { DiffFile, Finding, PRAnalysis, PRDiff, PullRequestResponse, Repository } from "@/types";
import { analysesApi, getToken, prsApi, reposApi } from "@/lib/api";
import { getPRStatus } from "@/lib/status";
import { bucketOf, worstBucket, type Bucket } from "@/lib/findings";
import { cn, timeAgo } from "@/lib/utils";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Chip, StatusBadge } from "@/components/ui/Badge";
import { Dropdown } from "@/components/ui/Field";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/Feedback";
import { Tabs } from "@/components/ui/Tabs";
import { Tooltip } from "@/components/ui/Tooltip";
import { useToast } from "@/components/ui/Toast";
import { ChangedFiles } from "@/components/pr/ChangedFiles";
import { DiffViewer } from "@/components/pr/DiffViewer";
import { FindingsPanel } from "@/components/pr/FindingsPanel";
import { AISummaryPanel } from "@/components/pr/AISummaryPanel";

type MobileTab = "code" | "findings" | "summary";

export default function PRDetailPage({ params }: { params: Promise<{ id: string; prNumber: string }> }) {
  const { id: repoId, prNumber } = use(params);
  const toast = useToast();

  const [repo, setRepo] = useState<Repository | null>(null);
  const [pr, setPR] = useState<PullRequestResponse | null>(null);
  const [analysis, setAnalysis] = useState<PRAnalysis | null>(null);
  const [diff, setDiff] = useState<PRDiff | null>(null);
  const [diffError, setDiffError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<MobileTab>("code");
  const [pendingScroll, setPendingScroll] = useState<number | null>(null);

  const loadDiff = useCallback(async () => {
    setDiffError(null);
    setDiff(null);
    try {
      setDiff(await prsApi.diff(getToken(), repoId, prNumber));
    } catch (e) {
      setDiffError(e instanceof Error ? e.message : "Could not load the diff.");
    }
  }, [repoId, prNumber]);

  const load = useCallback(async () => {
    const token = getToken();
    setLoading(true);
    setError(null);
    try {
      const [r, p] = await Promise.all([reposApi.get(token, repoId), prsApi.get(token, repoId, prNumber)]);
      setRepo(r);
      setPR(p);
      if (p.latest_analysis?.id) setAnalysis(await analysesApi.get(token, p.latest_analysis.id));
      setLoading(false);
      loadDiff(); // independent of the analysis; a GitHub hiccup must not hide the findings
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load pull request.");
      setLoading(false);
    }
  }, [repoId, prNumber, loadDiff]);

  useEffect(() => { load(); }, [load]);

  // Poll while the analysis is pending/running.
  const running = analysis?.status === "pending" || analysis?.status === "running";
  useEffect(() => {
    if (!analysis || !running) return;
    const t = setInterval(async () => {
      try { setAnalysis(await analysesApi.get(getToken(), analysis.id)); } catch { /* try again next tick */ }
    }, 3000);
    return () => clearInterval(t);
  }, [analysis?.id, running]); // eslint-disable-line react-hooks/exhaustive-deps

  async function rerun() {
    if (!pr) return;
    setTriggering(true);
    try {
      const res = await analysesApi.triggerManual(getToken(), pr.id);
      setAnalysis(await analysesApi.get(getToken(), res.analysis_id));
      toast.info("Analysis started — this usually takes 20–60 seconds.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not start the analysis.");
    } finally { setTriggering(false); }
  }

  const findings: Finding[] = useMemo(() => (analysis?.status === "completed" ? analysis.findings : []), [analysis]);

  const files: DiffFile[] = useMemo(() => diff?.files ?? [], [diff]);
  const markers = useMemo(() => {
    const m: Record<string, Bucket | null> = {};
    files.forEach((f) => { m[f.path] = worstBucket(findings.filter((x) => x.file_path === f.path)); });
    return m;
  }, [files, findings]);

  // Default to the most important file: first with a blocking finding, else the first file.
  useEffect(() => {
    if (!files.length || (selected && files.some((f) => f.path === selected))) return;
    setSelected((files.find((f) => markers[f.path] === "blocking") ?? files[0]).path);
  }, [files, markers, selected]);

  const current = files.find((f) => f.path === selected) ?? null;

  // Jump from a finding to its line in the diff.
  function jump(f: Finding) {
    if (!f.file_path || !files.some((x) => x.path === f.file_path)) return;
    setSelected(f.file_path);
    setTab("code");
    setPendingScroll(f.line_number);
  }
  useEffect(() => {
    if (pendingScroll == null && pendingScroll !== 0) return;
    const el = document.getElementById(`diff-line-${pendingScroll}`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    setPendingScroll(null);
  }, [pendingScroll, selected, tab]);

  if (loading) return <DetailSkeleton />;
  if (error || !pr) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <Card><ErrorState message={error ?? "Pull request not found."} onRetry={load} /></Card>
      </div>
    );
  }

  const status = getPRStatus({ latest_analysis: analysis ? { ...analysis, finding_counts: countBuckets(findings) } : null });
  const fileFindings = (path: string) => findings.filter((f) => f.file_path === path);

  const filesPanel = diff && (
    <>
      <div className="hidden lg:block"><ChangedFiles files={files} selected={selected} onSelect={setSelected} markers={markers} /></div>
      <div className="p-3 lg:hidden">
        <Dropdown label="Changed file" value={selected ?? ""} onChange={setSelected} options={files.map((f) => ({ value: f.path, label: f.path }))} />
      </div>
    </>
  );

  return (
    <div className="flex min-h-full flex-col px-4 py-6 sm:px-8 sm:py-8 lg:h-full">
      {/* Header */}
      <header className="mb-5">
        <Link href="/dashboard" className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
          <ArrowLeft className="h-4 w-4" />Back to Pull Requests
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-bold leading-snug sm:text-2xl">
              <span className="mr-3 text-muted">#{pr.github_pr_number}</span>{pr.title}
            </h1>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
              {repo && <Chip>{repo.full_name.split("/").pop()}</Chip>}
              <Chip className="font-mono"><GitBranch className="h-3 w-3" aria-hidden />{pr.head_branch} → {pr.base_branch}</Chip>
              <span className="text-muted">Opened by <span className="font-medium text-ink">@{pr.author_login}</span> · {timeAgo(pr.pr_created_at)}</span>
              <StatusBadge status={status} />
              <a href={pr.github_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
                GitHub<ExternalLink className="h-3 w-3" aria-hidden />
              </a>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ThemeToggle className="mr-1" />
            <Button variant="secondary" onClick={rerun} loading={triggering || running} disabled={running}>
              {!(triggering || running) && <RefreshCw className="h-4 w-4" />}{running ? "Analyzing…" : "Re-run Analysis"}
            </Button>
            <Tooltip text="Posting comments from CodePilot isn't supported yet — the check run already appears on the PR in GitHub.">
              <Button disabled aria-disabled><MessageSquare className="h-4 w-4" />Comment on PR</Button>
            </Tooltip>
          </div>
        </div>
      </header>

      {/* States before there is anything to review */}
      {!analysis && (
        <Card className="mb-5"><EmptyState icon={<Sparkles className="h-6 w-6" />} title="This PR hasn't been analyzed yet" description="Run an analysis to get AI findings, a risk score and a summary." action={<Button onClick={rerun} loading={triggering}>Analyze this PR</Button>} className="py-10" /></Card>
      )}
      {running && (
        <div role="status" className="mb-5 flex items-center gap-3 rounded-lg border border-line bg-subtle px-4 py-3 text-sm"><RefreshCw className="h-4 w-4 animate-spin text-primary" />Analysis in progress — findings will appear here automatically.</div>
      )}
      {analysis?.status === "failed" && (
        <div role="alert" className="mb-5 flex flex-wrap items-center gap-3 rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          <TriangleAlert className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">
            <strong>Analysis failed.</strong>{" "}
            {analysis.error_message ? <span className="break-words">{analysis.error_message}</span> : "GitHub may have been unreachable or the analysis service isn't running."}{" "}
            Try again in a moment.
          </span>
          <Button size="sm" variant="secondary" onClick={rerun} loading={triggering}>Retry</Button>
        </div>
      )}

      {/* Small screens: switch between panels */}
      <Tabs<MobileTab>
        label="Pull request sections"
        value={tab}
        onChange={setTab}
        className="mb-3 lg:hidden"
        items={[
          { key: "code", label: "Code Changes", count: files.length || pr.changed_files },
          { key: "findings", label: "AI Findings", count: findings.length },
          { key: "summary", label: "Summary" },
        ]}
      />

      {/* Three panels on large screens */}
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[250px_minmax(0,1fr)_340px]">
        <Card className={cn("flex min-h-0 flex-col overflow-hidden", tab === "code" ? "flex" : "hidden", "lg:flex")}>
          <h2 className="hidden border-b border-line px-4 py-3 font-sans text-sm font-semibold lg:block">Changed Files ({files.length || pr.changed_files})</h2>
          <div className="min-h-0 flex-1 overflow-y-auto scroll-thin">
            {diffError ? null : !diff ? <div className="space-y-2 p-3"><Skeleton className="h-9" /><Skeleton className="h-9" /><Skeleton className="h-9" /></div> : filesPanel}
          </div>
        </Card>

        <Card className={cn("min-h-[320px] min-w-0 flex-col overflow-hidden", tab === "code" ? "flex" : "hidden", "lg:flex")}>
          <div className="min-h-0 flex-1 overflow-auto scroll-thin">
            {diffError ? (
              <ErrorState message={diffError} onRetry={loadDiff} />
            ) : !diff ? (
              <div className="space-y-2 p-4"><Skeleton className="h-5 w-1/2" />{Array.from({ length: 10 }).map((_, i) => <Skeleton key={i} className="h-4" />)}</div>
            ) : !current ? (
              <EmptyState icon={<FileCode2 className="h-6 w-6" />} title="No file changes" description="GitHub reported no changed files for this pull request." />
            ) : (
              <>
                <DiffViewer key={current.path} file={current} findings={fileFindings(current.path)} />
                {diff.truncated && <p className="border-t border-line p-3 text-center text-xs text-muted">This diff is very large — only the first part is shown. View the rest on GitHub.</p>}
              </>
            )}
          </div>
        </Card>

        <div className={cn("min-h-0 flex-col gap-4", tab === "code" ? "hidden" : "flex", "lg:flex")}>
          <Card className={cn("overflow-y-auto scroll-thin", tab === "findings" ? "hidden" : "block", "lg:block lg:max-h-[45%] lg:shrink-0")}>
            {analysis?.status === "completed" ? <AISummaryPanel analysis={analysis} /> : <p className="p-6 text-center text-sm text-muted">The AI summary appears here once the analysis completes.</p>}
          </Card>
          <Card className={cn("flex min-h-0 flex-1 flex-col overflow-hidden", tab === "summary" ? "hidden" : "flex", "lg:flex")}>
            <h2 className="border-b border-line px-4 py-3 font-sans text-sm font-semibold">AI Findings ({findings.length})</h2>
            <div className="min-h-0 flex-1 overflow-y-auto scroll-thin">
              {analysis?.status === "completed" ? <FindingsPanel findings={findings} onJump={jump} /> : <p className="p-6 text-center text-sm text-muted">{running ? "Analyzing…" : "No analysis yet."}</p>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function countBuckets(findings: Finding[]) {
  const c = { blocking: 0, warning: 0, suggestion: 0 };
  findings.forEach((f) => { c[bucketOf(f.severity)]++; });
  return c;
}

function DetailSkeleton() {
  return (
    <div className="px-4 py-6 sm:px-8" aria-busy="true">
      <Skeleton className="mb-4 h-4 w-40" /><Skeleton className="mb-3 h-8 w-2/3" /><Skeleton className="mb-6 h-5 w-1/2" />
      <div className="grid gap-4 lg:grid-cols-[250px_1fr_340px]"><Skeleton className="h-96" /><Skeleton className="h-96" /><Skeleton className="h-96" /></div>
    </div>
  );
}
