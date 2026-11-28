"use client";

import { useRouter } from "next/navigation";
import { Table, Th, Td } from "@/components/ui/Table";
import { Chip } from "@/components/ui/Badge";
import { StatusBadge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { GitBranch } from "lucide-react";
import { getPRStatus, lastActivity } from "@/lib/status";
import { timeAgo } from "@/lib/utils";
import type { PullRequestResponse } from "@/types";

export interface PRRow { pr: PullRequestResponse; repoId: string; repoName: string }

const shortName = (full: string) => full.split("/").pop() ?? full;

export function PRTable({ rows }: { rows: PRRow[] }) {
  const router = useRouter();
  return (
    <Table>
      <thead>
        <tr>
          <Th>PR</Th><Th>Repository</Th><Th>Author</Th><Th>Changes</Th><Th>Analysis</Th><Th className="text-right">Updated</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ pr, repoId, repoName }) => {
          const href = `/dashboard/repositories/${repoId}/prs/${pr.github_pr_number}`;
          return (
            <tr key={pr.id} onClick={() => router.push(href)} className="group cursor-pointer transition-colors hover:bg-subtle">
              <Td>
                <a href={href} onClick={(e) => { e.preventDefault(); router.push(href); }} className="flex items-baseline gap-3 rounded focus-visible:ring-offset-0">
                  <span className="font-mono text-xs font-semibold text-muted">#{pr.github_pr_number}</span>
                  <span className="line-clamp-1 font-medium group-hover:text-primary">{pr.title}</span>
                </a>
              </Td>
              <Td><Chip title={repoName}><GitBranch className="h-3 w-3" aria-hidden />{shortName(repoName)}</Chip></Td>
              <Td>
                <span className="flex items-center gap-2"><Avatar login={pr.author_login} size={22} /><span className="hidden text-muted xl:inline">{pr.author_login}</span></span>
              </Td>
              <Td className="whitespace-nowrap font-mono text-xs">
                <span className="text-success">+{pr.additions}</span> <span className="text-danger">−{pr.deletions}</span>
              </Td>
              <Td><StatusBadge status={getPRStatus(pr)} /></Td>
              <Td className="whitespace-nowrap text-right text-muted">{timeAgo(lastActivity(pr))}</Td>
            </tr>
          );
        })}
      </tbody>
    </Table>
  );
}

export function PRTableSkeleton() {
  return (
    <div className="divide-y divide-line/70" aria-busy="true" aria-label="Loading pull requests">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-4">
          <div className="skeleton h-4 w-10" /><div className="skeleton h-4 flex-1" /><div className="skeleton hidden h-4 w-20 sm:block" /><div className="skeleton h-5 w-20 rounded-full" />
        </div>
      ))}
    </div>
  );
}
