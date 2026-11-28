"use client";

import { GitPullRequest, GitMerge, GitPullRequestClosed, Plus, Minus, Clock } from "lucide-react";
import type { PullRequestResponse } from "@/app/dashboard/repositories/[id]/page";
import { cn, riskColor, riskLabel, timeAgo } from "@/lib/utils";

interface PRCardProps {
  pr: PullRequestResponse;
  repoId: string;
}

const STATE_ICON = {
  open: GitPullRequest,
  merged: GitMerge,
  closed: GitPullRequestClosed,
};

const STATE_COLOR = {
  open: "text-green-600 bg-green-50 border-green-200",
  merged: "text-purple-600 bg-purple-50 border-purple-200",
  closed: "text-gray-500 bg-gray-50 border-gray-200",
};

export function PRCard({ pr, repoId }: PRCardProps) {
  const Icon = STATE_ICON[pr.state] ?? GitPullRequest;
  const hasAnalysis = !!pr.latest_analysis;
  const riskScore = pr.latest_analysis?.risk_score;

  return (
    <a
      href={`/dashboard/repositories/${repoId}/prs/${pr.github_pr_number}`}
      className="card p-4 flex items-start gap-4 hover:border-indigo-300 transition-colors group"
    >
      {/* State icon */}
      <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border", STATE_COLOR[pr.state])}>
        <Icon className="w-4 h-4" />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className="font-medium text-gray-900 group-hover:text-indigo-600 transition-colors text-sm leading-snug line-clamp-2">
            {pr.title}
          </p>
          {/* Risk badge */}
          {riskScore !== null && riskScore !== undefined && (
            <span className={cn("badge shrink-0 font-semibold", riskColor(riskScore),
              riskScore >= 75 ? "bg-red-50 border-red-200" :
              riskScore >= 50 ? "bg-orange-50 border-orange-200" :
              riskScore >= 25 ? "bg-yellow-50 border-yellow-200" :
              "bg-green-50 border-green-200"
            )}>
              {riskScore}
            </span>
          )}
          {!hasAnalysis && (
            <span className="badge bg-gray-50 text-gray-400 border-gray-200 shrink-0 text-xs">
              Not analyzed
            </span>
          )}
          {hasAnalysis && pr.latest_analysis?.status === "pending" && (
            <span className="badge bg-blue-50 text-blue-600 border-blue-200 shrink-0 text-xs animate-pulse">
              Analyzing…
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 mt-2 text-xs text-gray-400 flex-wrap">
          <span>#{pr.github_pr_number}</span>
          <span>by {pr.author_login}</span>
          <span className="flex items-center gap-1">
            <Plus className="w-3 h-3 text-green-500" />{pr.additions}
          </span>
          <span className="flex items-center gap-1">
            <Minus className="w-3 h-3 text-red-500" />{pr.deletions}
          </span>
          <span>{pr.changed_files} file{pr.changed_files !== 1 ? "s" : ""}</span>
          <span className="flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {timeAgo(pr.pr_created_at)}
          </span>
        </div>
      </div>
    </a>
  );
}
