"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";

export interface TabItem<K extends string> { key: K; label: string; count?: number; icon?: React.ReactNode }

/** Accessible tab list (arrow-key navigation). Content is rendered by the caller. */
export function Tabs<K extends string>({
  items, value, onChange, label, className,
}: { items: TabItem<K>[]; value: K; onChange: (k: K) => void; label: string; className?: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  function onKeyDown(e: React.KeyboardEvent, i: number) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = (i + (e.key === "ArrowRight" ? 1 : items.length - 1)) % items.length;
    onChange(items[next].key);
    refs.current[next]?.focus();
  }

  return (
    <div role="tablist" aria-label={label} className={cn("flex gap-1 overflow-x-auto border-b border-line scroll-thin", className)}>
      {items.map((t, i) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            ref={(el) => { refs.current[i] = el; }}
            role="tab"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(t.key)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "border-primary text-ink" : "border-transparent text-muted hover:text-ink"
            )}
          >
            {t.icon}
            {t.label}
            {t.count !== undefined && (
              <span className={cn("rounded-md px-1.5 text-xs", active ? "bg-primary-soft text-primary" : "bg-subtle text-muted")}>
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
