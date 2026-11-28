"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, AlertCircle } from "lucide-react";
import { authApi } from "@/lib/api";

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
      <main className="min-h-screen flex items-center justify-center">
        <div className="card p-8 max-w-sm w-full text-center">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
          <h2 className="font-semibold text-gray-900 mb-2">Authentication failed</h2>
          <p className="text-sm text-gray-500 mb-4">{error}</p>
          <a href="/login" className="btn-primary justify-center">
            Try again
          </a>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin mx-auto mb-3" />
        <p className="text-gray-500 text-sm">Signing you in via GitHub…</p>
      </div>
    </main>
  );
}

// useSearchParams() must be wrapped in <Suspense> or the production build fails.
export default function GitHubCallbackPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center">
          <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        </main>
      }
    >
      <CallbackContent />
    </Suspense>
  );
}
