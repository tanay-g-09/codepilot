"use client";

import { useState, useEffect } from "react";
import { use } from "react";
import {
  ArrowLeft, ExternalLink, Plus, Minus, FileCode,
  Loader2, RefreshCw, AlertCircle
} from "lucide-react";
import type { PRAnalysis } from "@/types";
import { analysesApi } from "@/lib/api";
import { RiskGauge } from "@/components/charts/RiskGauge";
import { FindingsList } from "@/components/pr/FindingsList";
import { AISummaryPanel } from "@/components/pr/AISummaryPanel";
import { timeAgo, formatDate } from "@/lib/utils";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export default function PRDetailPage({
  params,
}: {
  params: Promise<{ id: string; prNumber: string }>;
}) {
  const { id: repoId, prNumber } = use(params);
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") ?? "" : "";

  const [prData, setPRData] = useState<PRDetailData | null>(null);
  const [analysis, setAnalysis] = useState<PRAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [activeTab, setActiveTab] = useState<"findings" | "ai">("findings");

  interface PRDetailData {
    id: string;
    github_pr_number: number;
    title: string;
    author_login: string;
    state: string;
    additions: number;
    deletions: number;
    changed_files: number;
    github_url: string;
    pr_created_at: string;
    latest_analysis: { id: string; status: string } | null;
  }

  useEffect(() => {
    if (!token) return;

    async function load() {
      try {
        // Fetch PR details
        const prRes = await fetch(`${API_BASE}/repos/${repoId}/prs/${prNumber}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const pr: PRDetailData = await prRes.json();
        setPRData(pr);

        // Fetch latest analysis if exists
        if (pr.latest_analysis?.id) {
          const a = await analysesApi.get(token, pr.latest_analysis.id);
          setAnalysis(a);
        }
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [repoId, prNumber, token]);

  // Poll for analysis completion when status is pending/running
  useEffect(() => {
    if (!analysis || !["pending", "running"].includes(analysis.status)) return;
    const interval = setInterval(async () => {
      const updated = await analysesApi.get(token, analysis.id);
      setAnalysis(updated);
      if (updated.status === "completed" || updated.status === "failed") {
        clearInterval(interval);
      }
    }, 3000);
    return () => clearInterval(interval);
    // Re-create the polling timer only when the status changes (pending -> running -> done).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis?.status]);

  async function handleTriggerAnalysis() {
    if (!prData) return;
    setTriggering(true);
    try {
      const result = await analysesApi.triggerManual(token, prData.id);
      // Start polling
      const a = await analysesApi.get(token, result.analysis_id);
      setAnalysis(a);
    } finally {
      setTriggering(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (!prData) return null;

  const isPending = analysis?.status === "pending" || analysis?.status === "running";

  return (
    <div className="p-6 max-w-5xl mx-auto">
      {/* Back */}
      <a
        href={`/dashboard/repositories/${repoId}`}
        className="inline-flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-700 transition-colors mb-5"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to repository
      </a>

      {/* PR header */}
      <div className="card p-5 mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-gray-900 leading-snug">{prData.title}</h1>
            <div className="flex items-center gap-3 mt-2 text-sm text-gray-500">
              <span>#{prData.github_pr_number}</span>
              <span>by <strong className="text-gray-700">{prData.author_login}</strong></span>
              <span>{formatDate(prData.pr_created_at)}</span>
              <a
                href={prData.github_url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-indigo-600 hover:text-indigo-800"
              >
                GitHub <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>

          {/* Risk gauge */}
          {analysis?.risk_score !== null && analysis?.risk_score !== undefined && (
            <div className="shrink-0">
              <RiskGauge score={analysis.risk_score} size="md" />
            </div>
          )}
        </div>

        {/* Diff stats */}
        <div className="flex items-center gap-4 mt-4 pt-4 border-t border-gray-100 text-sm">
          <span className="flex items-center gap-1 text-green-600">
            <Plus className="w-4 h-4" />{prData.additions} additions
          </span>
          <span className="flex items-center gap-1 text-red-500">
            <Minus className="w-4 h-4" />{prData.deletions} deletions
          </span>
          <span className="flex items-center gap-1 text-gray-500">
            <FileCode className="w-4 h-4" />{prData.changed_files} files
          </span>
        </div>
      </div>

      {/* Analysis section */}
      {!analysis && !isPending && (
        <div className="card p-8 text-center">
          <AlertCircle className="w-8 h-8 text-gray-300 mx-auto mb-3" />
          <p className="text-gray-500 mb-4">This PR hasn&apos;t been analyzed yet.</p>
          <button
            onClick={handleTriggerAnalysis}
            disabled={triggering}
            className="btn-primary"
          >
            {triggering ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Analyze this PR
          </button>
        </div>
      )}

      {isPending && (
        <div className="card p-8 text-center">
          <Loader2 className="w-8 h-8 text-indigo-400 mx-auto mb-3 animate-spin" />
          <p className="text-gray-500">Analysis in progress…</p>
          <p className="text-xs text-gray-400 mt-1">This usually takes 20–60 seconds.</p>
        </div>
      )}

      {analysis?.status === "completed" && (
        <>
          {/* Tab bar */}
          <div className="flex items-center gap-1 bg-gray-100 rounded-lg p-1 mb-5 w-fit">
            {(["findings", "ai"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${
                  activeTab === tab
                    ? "bg-white text-gray-900 shadow-sm"
                    : "text-gray-500 hover:text-gray-700"
                }`}
              >
                {tab === "findings"
                  ? `Findings (${analysis.findings.length})`
                  : "AI Review"}
              </button>
            ))}
          </div>

          {activeTab === "findings" ? (
            <FindingsList findings={analysis.findings} />
          ) : (
            <AISummaryPanel analysis={analysis} />
          )}
        </>
      )}

      {analysis?.status === "failed" && (
        <div className="card p-6 border-red-200 bg-red-50 text-red-700 text-sm">
          <p>
            <strong>Analysis failed.</strong> This can happen if GitHub was unreachable or the
            worker is not running. Check the worker terminal for the error, then try again.
          </p>
          <button onClick={handleTriggerAnalysis} disabled={triggering} className="btn-primary mt-4">
            {triggering ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            Retry analysis
          </button>
        </div>
      )}
    </div>
  );
}
