"use client";

import { useEffect, useState, type ReactNode } from "react";

/** Flash banner that stays visible briefly and auto-dismisses after durationMs (default 2s). */
export function AutoDismissAlert({
  className,
  role = "status",
  durationMs = 2000,
  clearUrlParams = false,
  resetKey = "default",
  children,
}: {
  className: string;
  role?: "status" | "alert";
  durationMs?: number;
  clearUrlParams?: boolean;
  resetKey?: string | number;
  children: ReactNode;
}) {
  const [dismissedKey, setDismissedKey] = useState<string | number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDismissedKey(resetKey);
    }, durationMs);
    if (clearUrlParams && typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (
        url.searchParams.has("notice") ||
        url.searchParams.has("error") ||
        url.searchParams.has("reset") ||
        url.searchParams.has("joined") ||
        url.searchParams.has("sent") ||
        url.searchParams.has("saved") ||
        url.searchParams.has("count")
      ) {
        url.searchParams.delete("notice");
        url.searchParams.delete("error");
        url.searchParams.delete("reset");
        url.searchParams.delete("joined");
        url.searchParams.delete("sent");
        url.searchParams.delete("saved");
        url.searchParams.delete("count");
        window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
      }
    }
    return () => window.clearTimeout(timer);
  }, [durationMs, clearUrlParams, resetKey]);

  if (dismissedKey === resetKey) return null;

  return (
    <div className={className} role={role}>
      {children}
    </div>
  );
}
