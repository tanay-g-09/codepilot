"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, AlertCircle } from "lucide-react";
import { authApi } from "@/lib/api";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Footer } from "@/components/layout/Footer";

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  // GitHub's one-time code can only be used once. In development React runs effects
  // twice, so this guard makes sure we only exchange the code a single time.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const code = searchParams.get("code");
    if (!code) {
      setError("No OAuth code received from GitHub.");
      return;
    }

    async function exchange(oauthCode: string) {
      try {
        const tokens = await authApi.exchangeCode(oauthCode);
        localStorage.setItem("access_token", tokens.access_token);

        const user = await authApi.getMe(tokens.access_token);
        localStorage.setItem("user", JSON.stringify(user));

        router.replace("/dashboard");
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Authentication failed.");
      }
    }

    exchange(code);
  }, [searchParams, router]);

  if (error) {
    return (
      <main className="flex min-h-screen flex-col bg-bg">
        <div className="flex flex-1 items-center justify-center px-4">
        <Card role="alert" className="w-full max-w-sm p-8 text-center">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-danger" />
          <h2 className="mb-2 text-base font-semibold">Authentication failed</h2>
          <p className="mb-5 text-sm text-muted">{error}</p>
          <a href="/login"><Button className="w-full">Try again</Button></a>
        </Card>
        </div>
        <Footer />
      </main>
    );
  }

  return (
    <main className="flex min-h-screen flex-col bg-bg">
      <div className="flex flex-1 items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto mb-3 h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted">Signing you in via GitHub…</p>
        </div>
      </div>
      <Footer />
    </main>
  );
}

// useSearchParams() must be wrapped in <Suspense> or the production build fails.
export default function GitHubCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen flex-col bg-bg">
          <div className="flex flex-1 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
          <Footer />
        </main>
      }
    >
      <CallbackContent />
    </Suspense>
  );
}
