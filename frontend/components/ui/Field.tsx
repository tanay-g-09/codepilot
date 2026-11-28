"use client";

import { ChevronDown, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const control =
  "h-9 w-full rounded-lg border border-line bg-surface text-sm text-ink placeholder:text-muted shadow-card transition-colors hover:border-muted/50 focus-visible:ring-offset-0";

export function SearchField({
  value, onChange, placeholder = "Search…", className,
}: { value: string; onChange: (v: string) => void; placeholder?: string; className?: string }) {
  return (
    <div className={cn("relative", className)}>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={cn(control, "pl-9 pr-3")}
      />
    </div>
  );
}

export function TextField(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={cn(control, "px-3", props.className)} />;
}

/** Dropdown. A styled native <select>: fully keyboard/screen-reader accessible and works on mobile. */
export function Dropdown({
  value, onChange, options, label, className, icon,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  label: string;
  className?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className={cn("relative", className)}>
      {icon && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">{icon}</span>}
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className={cn(control, "appearance-none pr-9", icon ? "pl-9" : "pl-3", "cursor-pointer")}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
    </div>
  );
}
