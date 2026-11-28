"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, GitBranch, Globe, Lock, Plus, Webhook } from "lucide-react";
import type { Repository } from "@/types";
import { getToken, reposApi } from "@/lib/api";
import { timeAgo } from "@/lib/utils";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/Button";
import { Badge, Chip } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { Table, Th, Td } from "@/components/ui/Table";
import { ErrorState } from "@/components/ui/Feedback";
import { NoRepos } from "@/components/repo/NoRepos";
import { ConnectRepoModal } from "@/components/repo/ConnectRepoModal";

export default function RepositoriesPage() {
  const [repos, setRepos] = useState<Repository[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    setError(null);
    reposApi.list(getToken()).then(setRepos).catch((e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader
        title="Repositories"
        subtitle="GitHub repositories connected to CodePilot."
        actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Connect Repository</Button>}
      />

      <Card className="overflow-hidden">
        {error ? (
          <ErrorState message={error} onRetry={load} />
        ) : repos === null ? (
          <div className="divide-y divide-line/70" aria-busy="true">
            {[0, 1, 2].map((i) => <div key={i} className="flex gap-4 px-4 py-5"><div className="skeleton h-4 w-48" /><div className="skeleton h-4 flex-1" /></div>)}
          </div>
        ) : repos.length === 0 ? (
          <NoRepos onConnect={() => setOpen(true)} />
        ) : (
          <Table>
            <thead>
              <tr><Th>Repository</Th><Th>Owner</Th><Th>Status</Th><Th>Default branch</Th><Th>Last sync</Th><Th><span className="sr-only">Details</span></Th></tr>
            </thead>
            <tbody>
              {repos.map((r) => {
                const [owner, name] = r.full_name.split("/");
                return (
                  <tr key={r.id} className="group transition-colors hover:bg-subtle">
                    <Td>
                      <Link href={`/dashboard/repositories/${r.id}`} className="flex items-center gap-2 font-medium group-hover:text-primary">
                        {name}
                        {r.is_private ? <Lock className="h-3.5 w-3.5 text-muted" aria-label="Private" /> : <Globe className="h-3.5 w-3.5 text-muted" aria-label="Public" />}
                      </Link>
                      {r.description && <p className="mt-0.5 line-clamp-1 max-w-xs text-xs text-muted">{r.description}</p>}
                    </Td>
                    <Td><span className="flex items-center gap-2"><Avatar login={owner} size={20} />{owner}</span></Td>
                    <Td>
                      <Badge className={r.webhook_active ? "border-success/30 bg-success-soft text-success" : "border-line bg-subtle text-muted"}>
                        <Webhook className="h-3 w-3" aria-hidden />{r.webhook_active ? "Webhook active" : "No webhook"}
                      </Badge>
                    </Td>
                    <Td><Chip className="font-mono"><GitBranch className="h-3 w-3" aria-hidden />{r.default_branch}</Chip></Td>
                    <Td className="whitespace-nowrap text-muted">{r.last_synced_at ? timeAgo(r.last_synced_at) : "Never"}</Td>
                    <Td className="text-right">
                      <Link href={`/dashboard/repositories/${r.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                        Details<ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </Td>
                  </tr>
                );
              })}
            </tbody>
          </Table>
        )}
      </Card>

      <ConnectRepoModal open={open} onClose={() => setOpen(false)} onConnected={load} />
    </div>
  );
}
