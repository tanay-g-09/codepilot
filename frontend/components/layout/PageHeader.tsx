import { ThemeToggle } from "@/components/ui/ThemeToggle";

export function PageHeader({ title, subtitle, actions, back }: {
  title: React.ReactNode; subtitle?: string; actions?: React.ReactNode; back?: React.ReactNode;
}) {
  return (
    <header className="mb-6">
      {back && <div className="mb-3">{back}</div>}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle />
          {actions}
        </div>
      </div>
    </header>
  );
}
