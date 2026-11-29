import Link from "next/link";
import { Footer } from "@/components/layout/Footer";
import { Logo } from "@/components/layout/Sidebar";

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col bg-bg">
      <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
        <Logo />
        <h1 className="text-3xl font-bold">Page not found</h1>
        <p className="text-sm text-muted">That page doesn&apos;t exist or has moved.</p>
        <Link href="/dashboard" className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-fg hover:bg-primary-hover">Go to dashboard</Link>
      </div>
      <Footer />
    </main>
  );
}
