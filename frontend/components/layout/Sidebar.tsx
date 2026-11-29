"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, GitBranch, GitPullRequest, LogOut, Settings, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/Avatar";

const NAV = [
  { href: "/dashboard", label: "Pull Requests", icon: GitPullRequest },
  { href: "/dashboard/repositories", label: "Repositories", icon: GitBranch },
  { href: "/dashboard/insights", label: "Insights", icon: BarChart3 },
  { href: "/dashboard/rules", label: "Rules & Policies", icon: ShieldCheck },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

/** Which nav item owns the current URL. PR detail pages live under /repositories/... but belong to "Pull Requests". */
export function activeNav(pathname: string): string {
  if (/^\/dashboard\/repositories\/[^/]+\/prs\//.test(pathname)) return "/dashboard";
  const match = NAV.filter((n) => n.href !== "/dashboard" && pathname.startsWith(n.href)).sort((a, b) => b.href.length - a.href.length)[0];
  return match?.href ?? "/dashboard";
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-mono text-[17px] font-bold tracking-tight", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/logo-mark.png" alt="" width={32} height={32} className="h-8 w-8 rounded-full" />
      CodePilot AI
    </span>
  );
}

export function Sidebar({ username, onNavigate, onSignOut }: { username: string | null; onNavigate?: () => void; onSignOut: () => void }) {
  const pathname = usePathname();
  const current = activeNav(pathname);

  return (
    <aside className="flex h-full w-64 flex-col bg-sidebar text-sidebar-ink">
      <div className="px-5 py-5 text-sidebar-active"><Logo /></div>

      <nav aria-label="Main" className="flex-1 space-y-1 px-3 py-2">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === current;
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                active ? "bg-white/15 text-sidebar-active" : "hover:bg-white/10 hover:text-sidebar-active"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="m-3 flex items-center gap-3 rounded-lg border-t border-white/10 px-2 pt-4">
        <Avatar login={username ?? ""} size={32} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-sidebar-active">{username ?? "Loading…"}</p>
          <p className="text-xs opacity-70">GitHub account</p>
        </div>
        <button onClick={onSignOut} aria-label="Sign out" title="Sign out" className="rounded-md p-1.5 opacity-70 transition hover:bg-white/10 hover:opacity-100">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
