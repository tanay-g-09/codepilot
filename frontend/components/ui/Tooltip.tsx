import { cn } from "@/lib/utils";

/** CSS-only tooltip (shows on hover and keyboard focus). Wraps any element. */
export function Tooltip({ text, children, className }: { text: string; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("group/tip relative inline-flex", className)}>
      {children}
      <span
        role="tooltip"
        className="pointer-events-none absolute left-1/2 top-full z-40 mt-2 w-max max-w-[16rem] -translate-x-1/2 rounded-md bg-ink px-2 py-1 text-xs text-bg opacity-0 shadow-pop transition-opacity group-hover/tip:opacity-100 group-focus-within/tip:opacity-100"
      >
        {text}
      </span>
    </span>
  );
}
