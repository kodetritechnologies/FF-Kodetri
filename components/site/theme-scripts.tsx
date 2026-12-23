"use client";

import { useEffect } from "react";

const inFlight = new Map<string, Promise<void>>();

/**
 * Loads one script URL at most once per page load so React StrictMode remounts
 * cannot insert duplicate tags or double-execute theme initialisers.
 */
function loadScriptOnce(src: string): Promise<void> {
  const existing = inFlight.get(src);
  if (existing) return existing;
  const promise = new Promise<void>((resolve) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.body.appendChild(script);
  });
  inFlight.set(src, promise);
  return promise;
}

/**
 * Loads theme scripts sequentially after React hydration finishes so early DOM
 * mutations (smooth scroll, pinned spacers, icons) never trigger hydration errors
 * or leave theme listeners bound to replaced server nodes.
 */
export function ThemeScripts({ srcs }: { srcs: string[] }) {
  const serialized = JSON.stringify(srcs);

  useEffect(() => {
    const list = JSON.parse(serialized) as string[];
    let cancelled = false;
    (async () => {
      for (const src of list) {
        if (cancelled) return;
        await loadScriptOnce(src);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [serialized]);

  return null;
}
