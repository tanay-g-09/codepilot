import { FileWarning, KeyRound, Copy, ListChecks, TestTube2, Terminal, Info } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";

// These mirror backend/app/services/analyzer/rule_engine.py. There is no rules API yet, so this page is read-only.
const RULES = [
  { icon: FileWarning, name: "Large pull request", severity: "Warning", text: "Over 500 changed lines or more than 20 files is a warning; over 1,000 changed lines is blocking. Big PRs are hard to review thoroughly." },
  { icon: TestTube2, name: "Missing tests", severity: "Warning", text: "Source files changed but no test files were touched." },
  { icon: KeyRound, name: "Hardcoded secrets", severity: "Blocking", text: "API keys, tokens and passwords committed in plain text." },
  { icon: ListChecks, name: "TODO / FIXME markers", severity: "Suggestion", text: "New TODO or FIXME comments added in this change." },
  { icon: Copy, name: "Duplicate imports", severity: "Warning", text: "The same module imported more than once in a file." },
  { icon: Terminal, name: "Debug logging", severity: "Warning", text: "console.log statements left in JavaScript/TypeScript code." },
];

const tone: Record<string, string> = {
  Blocking: "border-danger/30 bg-danger-soft text-danger",
  Warning: "border-warn/30 bg-warn-soft text-warn",
  Suggestion: "border-line bg-subtle text-muted",
};

export default function RulesPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-8 sm:py-8">
      <PageHeader title="Rules & Policies" subtitle="Checks CodePilot runs on every pull request, alongside the Gemini AI review." />

      <div className="mb-5 flex items-start gap-3 rounded-lg border border-line bg-primary-soft p-3 text-sm">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
        <p>These rules are built in and currently read-only. Custom, per-repository policies are not available yet.</p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {RULES.map(({ icon: Icon, name, severity, text }) => (
          <li key={name}>
            <Card className="h-full p-4">
              <div className="mb-2 flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-subtle text-muted"><Icon className="h-4 w-4" /></span>
                <h2 className="flex-1 font-sans text-sm font-semibold">{name}</h2>
                <Badge className={tone[severity]}>{severity}</Badge>
              </div>
              <p className="text-sm leading-relaxed text-muted">{text}</p>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
