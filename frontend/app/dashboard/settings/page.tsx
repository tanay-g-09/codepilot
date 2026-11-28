"use client";

import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import type { User } from "@/types";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Avatar } from "@/components/ui/Avatar";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export default function SettingsPage() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("user");
      if (raw) setUser(JSON.parse(raw) as User);
    } catch { /* ignore corrupted data */ }
  }, []);

  function signOut() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader title="Settings" subtitle="Your account and connection details." />

      <Card className="mb-6 p-5">
        <h2 className="mb-4 font-sans text-base font-semibold">Account</h2>
        {user ? (
          <div className="flex items-center gap-4">
            <Avatar login={user.username} size={48} />
            <dl className="grid flex-1 grid-cols-[100px_1fr] gap-y-2 text-sm">
              <dt className="text-muted">GitHub user</dt><dd className="font-medium">{user.username}</dd>
              <dt className="text-muted">Email</dt><dd>{user.email ?? "Not public on GitHub"}</dd>
              <dt className="text-muted">GitHub ID</dt><dd className="font-mono">{user.github_id}</dd>
            </dl>
          </div>
        ) : (
          <p className="text-sm text-muted">No profile loaded.</p>
        )}
        <Button variant="secondary" className="mt-5" onClick={signOut}><LogOut className="h-4 w-4" />Sign out</Button>
      </Card>

      <Card className="p-5">
        <h2 className="mb-4 font-sans text-base font-semibold">Connection</h2>
        <dl className="grid grid-cols-[100px_1fr] gap-y-2 text-sm">
          <dt className="text-muted">API URL</dt><dd className="break-all font-mono">{API_URL}</dd>
        </dl>
        <p className="mt-4 text-sm leading-relaxed text-muted">
          Automatic analysis on every new pull request needs GitHub to reach your backend, which is not possible from{" "}
          <code className="rounded bg-subtle px-1 font-mono text-xs">localhost</code>. While developing locally, use{" "}
          <strong className="text-ink">Sync</strong> on the Pull Requests page, then open a PR and run the analysis. When you deploy the
          backend (or use a tunnel such as ngrok) set <code className="rounded bg-subtle px-1 font-mono text-xs">APP_URL</code> to the public address and
          automatic webhooks will work.
        </p>
      </Card>
    </div>
  );
}
