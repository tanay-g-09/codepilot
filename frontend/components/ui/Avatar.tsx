"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

/** GitHub avatar for a login, falling back to the first letter if the image can't load. */
export function Avatar({ login, size = 24, className }: { login: string; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.42) };
  if (failed || !login) {
    return (
      <span style={style} className={cn("inline-flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary", className)} aria-hidden>
        {login?.[0]?.toUpperCase() ?? "?"}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://github.com/${encodeURIComponent(login)}.png?size=${size * 2}`}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn("shrink-0 rounded-full bg-subtle", className)}
    />
  );
}
