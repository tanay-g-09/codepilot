import { Bug, GitFork, Github, Plus, ScanSearch, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/Feedback";

/** First-run state: no repositories connected yet. */
export function NoRepos({ onConnect }: { onConnect: () => void }) {
  const tiles = [
    { icon: ScanSearch, title: "Automated reviews", text: "AI analyzes every PR" },
    { icon: Bug, title: "Find issues early", text: "Bugs, security, and more" },
    { icon: Sparkles, title: "Improve code quality", text: "Actionable suggestions" },
  ];
  return (
    <EmptyState
      icon={<span className="relative"><Github className="h-7 w-7" /><GitFork className="sr-only" /></span>}
      title="No repositories connected"
      description="Connect a GitHub repository to start getting AI-powered code reviews on your pull requests."
      action={<Button size="lg" onClick={onConnect}><Plus className="h-4 w-4" />Connect Repository</Button>}
      className="py-16"
    >
      <ul className="mt-12 grid w-full max-w-2xl grid-cols-1 gap-6 sm:grid-cols-3">
        {tiles.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex flex-col items-center gap-1">
            <span className="mb-1 flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-primary"><Icon className="h-4 w-4" /></span>
            <span className="text-sm font-semibold">{title}</span>
            <span className="text-xs text-muted">{text}</span>
          </li>
        ))}
      </ul>
    </EmptyState>
  );
}
