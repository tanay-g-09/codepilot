import { AlertTriangle, Check, Loader2, OctagonAlert, Minus, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PRStatus } from "@/lib/status";

export function Badge({ className, ...rest }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", className)}
      {...rest}
    />
  );
}

/** Neutral "chip" used for repo names, branches, etc. */
export function Chip({ className, ...rest }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("inline-flex items-center gap-1 rounded-md border border-line bg-subtle px-1.5 py-0.5 text-xs text-muted", className)} {...rest} />;
}

const STATUS_STYLE: Record<PRStatus["kind"], string> = {
  passed: "border-success/30 bg-success-soft text-success",
  findings: "border-warn/30 bg-warn-soft text-warn",
  blocking: "border-danger/30 bg-danger-soft text-danger",
  analyzing: "border-line bg-subtle text-muted",
  failed: "border-danger/30 bg-danger-soft text-danger",
  none: "border-line bg-transparent text-muted",
};

/** PR analysis status pill. Passed green · Findings amber · Blocking red · Analyzing neutral+animated. */
export function StatusBadge({ status }: { status: PRStatus }) {
  const Icon = {
    passed: Check, findings: AlertTriangle, blocking: OctagonAlert,
    analyzing: Loader2, failed: XCircle, none: Minus,
  }[status.kind];
  return (
    <Badge className={STATUS_STYLE[status.kind]}>
      <Icon className={cn("h-3 w-3", status.kind === "analyzing" && "animate-spin")} aria-hidden />
      {status.label}
    </Badge>
  );
}
