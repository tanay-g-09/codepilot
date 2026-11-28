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
    <main className="min-h-screen flex items-center justify-center">
      <Loader2 className="w-6 h-6 text-indigo-500 animate-spin" />
    </main>
  );
}
