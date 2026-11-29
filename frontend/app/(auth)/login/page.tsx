import { AlertTriangle, Check, CheckCircle2, Github, Lock } from "lucide-react";
import { Logo } from "@/components/layout/Sidebar";
import { Footer } from "@/components/layout/Footer";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

// Unchanged: the existing GitHub OAuth flow.
const GITHUB_OAUTH_URL = `https://github.com/login/oauth/authorize?client_id=${process.env.NEXT_PUBLIC_GITHUB_CLIENT_ID}&scope=repo%20read:user`;

const highlights = ["AI-powered code analysis", "Security & quality checks", "Actionable PR feedback"];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ expired?: string }> }) {
  const { expired } = await searchParams;
  return (
    <main className="min-h-screen bg-bg">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-5 sm:px-8">
        <header className="flex items-center justify-between py-6">
          <Logo className="text-ink" />
          <ThemeToggle />
        </header>

        <div className="grid flex-1 items-center gap-12 pb-16 lg:grid-cols-2 lg:gap-8">
          <section>
            <h1 className="text-4xl font-bold leading-[1.1] sm:text-5xl">
              AI code reviews for your GitHub pull requests.
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
              Catch bugs, security issues and code smells before they reach production.
            </p>

            <ul className="mt-8 space-y-3">
              {highlights.map((h) => (
                <li key={h} className="flex items-center gap-3 text-[15px]">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-primary-fg"><Check className="h-3 w-3" strokeWidth={3} /></span>
                  {h}
                </li>
              ))}
            </ul>

            {expired && (
              <p role="status" className="mt-8 max-w-md rounded-lg border border-warn/30 bg-warn-soft px-3 py-2 text-sm text-warn">
                Your session expired. Please sign in again.
              </p>
            )}

            <a
              href={GITHUB_OAUTH_URL}
              className="mt-8 inline-flex h-12 items-center gap-3 rounded-lg bg-primary px-8 text-[15px] font-semibold text-primary-fg shadow-card transition-colors hover:bg-primary-hover"
            >
              <Github className="h-5 w-5" aria-hidden />
              Sign in with GitHub
            </a>
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted"><Lock className="h-3 w-3" aria-hidden />Secure GitHub OAuth sign-in</p>
          </section>

          <HeroIllustration />
        </div>

        <Footer />
      </div>
    </main>
  );
}

/** Decorative product preview, built in markup so it follows the theme. Hidden from assistive tech. */
function HeroIllustration() {
  const bar = (w: string, tone: string) => <div className={`h-2 rounded-full ${tone}`} style={{ width: w }} />;
  return (
    <div aria-hidden className="relative mx-auto hidden h-[380px] w-full max-w-lg sm:block">
      <div className="absolute inset-x-6 top-6 h-64 rounded-full bg-primary-soft blur-3xl" />
      <div className="absolute left-0 top-10 w-[78%] overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-1.5 bg-sidebar px-3 py-2">
          <span className="h-2 w-2 rounded-full bg-red-400" /><span className="h-2 w-2 rounded-full bg-yellow-400" /><span className="h-2 w-2 rounded-full bg-green-400" />
        </div>
        <div className="space-y-3 p-4">
          {bar("55%", "bg-subtle")}
          <div className="space-y-2 rounded-md bg-diff-add p-2">{bar("80%", "bg-primary/40")}{bar("45%", "bg-primary/40")}</div>
          {bar("65%", "bg-subtle")}
          <div className="space-y-2 rounded-md bg-diff-rem p-2">{bar("70%", "bg-danger/40")}{bar("35%", "bg-danger/40")}</div>
          {bar("50%", "bg-subtle")}
        </div>
      </div>
      <div className="absolute right-4 top-0 flex items-center gap-1.5 rounded-lg bg-sidebar px-3 py-1.5 text-xs font-medium text-sidebar-active shadow-pop">
        <span className="text-primary">✦</span> AI Review <CheckCircle2 className="h-3.5 w-3.5 text-primary" />
      </div>
      <div className="absolute bottom-6 right-0 w-52 space-y-3 rounded-xl border border-line bg-surface p-4 text-sm shadow-pop">
        <p className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-danger text-white"><AlertTriangle className="h-3 w-3" /></span>2 issues found</p>
        <p className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-warn text-white"><AlertTriangle className="h-3 w-3" /></span>3 suggestions</p>
        <p className="flex items-center gap-2"><span className="flex h-5 w-5 items-center justify-center rounded-full bg-success text-white"><Check className="h-3 w-3" /></span>Looks good</p>
      </div>
    </div>
  );
}
