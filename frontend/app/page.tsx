"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";

/** Home page: send signed-in users to the dashboard and everyone else to the login page. */
export default function HomePage() {
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    window.location.replace(token ? "/dashboard" : "/login");
  }, []);

  return (
    <main className="flex min-h-screen items-center justify-center bg-bg">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
    </main>
  );
}
