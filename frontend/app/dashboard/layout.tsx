"use client";

import { useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { Sidebar, Logo } from "@/components/layout/Sidebar";
import { Footer } from "@/components/layout/Footer";
import { IconButton } from "@/components/ui/Button";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [drawer, setDrawer] = useState(false);
  const [username, setUsername] = useState<string | null>(null);

  useEffect(() => {
    // Not signed in? Go to the login page.
    if (!localStorage.getItem("access_token")) {
      window.location.replace("/login");
      return;
    }
    try {
      const raw = localStorage.getItem("user");
      if (raw) setUsername(JSON.parse(raw).username);
    } catch { /* ignore corrupted data */ }
  }, []);

  function signOut() {
    localStorage.removeItem("access_token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  }

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [drawer]);

  return (
    <div className="flex h-screen overflow-hidden bg-bg">
      <div className="hidden shrink-0 lg:block">
        <Sidebar username={username} onSignOut={signOut} />
      </div>

      {drawer && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="absolute inset-0 animate-fade-in bg-black/40" onClick={() => setDrawer(false)} aria-hidden />
          <div className="relative z-50 animate-slide-up"><Sidebar username={username} onSignOut={signOut} onNavigate={() => setDrawer(false)} /></div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-line bg-sidebar px-4 py-2.5 text-sidebar-active lg:hidden">
          <IconButton label="Open menu" onClick={() => setDrawer(true)} className="text-sidebar-active hover:bg-white/10 hover:text-sidebar-active"><Menu className="h-5 w-5" /></IconButton>
          <Logo className="text-base" />
        </div>
        <main className="flex flex-1 flex-col overflow-y-auto"><div className="flex-1">{children}</div><Footer /></main>
      </div>
    </div>
  );
}
