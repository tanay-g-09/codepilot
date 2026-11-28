"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

/** Segmented light/dark switch. The choice is saved in localStorage; the initial value comes from the no-flash script in layout.tsx. */
export function ThemeToggle({ className }: { className?: string }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);

  function set(next: boolean) {
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try { localStorage.setItem("theme", next ? "dark" : "light"); } catch { /* private mode */ }
  }

  const btn = (active: boolean) =>
    cn("flex h-7 w-7 items-center justify-center rounded-md transition-colors", active ? "bg-surface text-ink shadow-card" : "text-muted hover:text-ink");
  return (
    <div role="group" aria-label="Colour theme" className={cn("inline-flex items-center gap-0.5 rounded-lg border border-line bg-subtle p-0.5", className)}>
      <button type="button" aria-label="Light theme" aria-pressed={!dark} onClick={() => set(false)} className={btn(!dark)}><Sun className="h-4 w-4" /></button>
      <button type="button" aria-label="Dark theme" aria-pressed={dark} onClick={() => set(true)} className={btn(dark)}><Moon className="h-4 w-4" /></button>
    </div>
  );
}
