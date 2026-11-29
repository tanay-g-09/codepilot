"use client";

import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { Footer } from "@/components/layout/Footer";

/** Home page: send signed-in users to the dashboard and everyone else to the login page. */
export default function HomePage() {
  useEffect(() => {
    const token = localStorage.getItem("access_token");
    window.location.replace(token ? "/dashboard" : "/login");
  }, []);

  return (
    <main className="flex min-h-screen flex-col bg-bg">
      <div className="flex flex-1 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
      <Footer />
    </main>
  );
}
