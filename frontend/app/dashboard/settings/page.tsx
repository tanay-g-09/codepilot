"use client";

import { useEffect, useState } from "react";
import { LogOut } from "lucide-react";
import type { User } from "@/types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export default function SettingsPage() {
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("user");
      if (raw) setUser(JSON.parse(raw) as User);
    } catch {
      // ignore corrupted data
    }
  }, []);

  function signOut() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  }

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold text-gray-900 mb-8">Settings</h1>

      <section className="card p-5 mb-6">
        <h2 className="font-semibold text-gray-900 mb-4">Account</h2>
        {user ? (
          <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm">
            <dt className="text-gray-400">GitHub user</dt>
            <dd className="font-medium text-gray-800">{user.username}</dd>
            <dt className="text-gray-400">Email</dt>
            <dd className="text-gray-800">{user.email ?? "Not public on GitHub"}</dd>
            <dt className="text-gray-400">GitHub ID</dt>
            <dd className="text-gray-800">{user.github_id}</dd>
          </dl>
        ) : (
          <p className="text-sm text-gray-400">No profile loaded.</p>
        )}
        <button onClick={signOut} className="btn-secondary mt-5">
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
      </section>

      <section className="card p-5">
        <h2 className="font-semibold text-gray-900 mb-4">Connection</h2>
        <dl className="grid grid-cols-[120px_1fr] gap-y-2 text-sm">
          <dt className="text-gray-400">API URL</dt>
          <dd className="font-mono text-gray-800">{API_URL}</dd>
        </dl>
        <p className="text-sm text-gray-500 mt-4 leading-relaxed">
          Automatic analysis on every new pull request needs GitHub to reach your backend, which
          is not possible from <code>localhost</code>. While developing locally, open a repository
          and use <strong>Sync from GitHub</strong>, then <strong>Analyze this PR</strong>. When you
          deploy the backend (or use a tunnel such as ngrok) set <code>APP_URL</code> to the public
          address and automatic webhooks will work.
        </p>
      </section>
    </div>
  );
}
