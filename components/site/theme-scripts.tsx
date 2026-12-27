"use client";

import { useEffect } from "react";

const appended = new Set<string>();

/**
 * Loads theme scripts after React hydration while letting the browser download them
 * in parallel and execute them strictly in list order (`async = false`).
 */
export function ThemeScripts({ srcs }: { srcs: string[] }) {
  const serialized = JSON.stringify(srcs);

  useEffect(() => {
    const list = JSON.parse(serialized) as string[];
    for (const src of list) {
      if (appended.has(src)) continue;
      appended.add(src);
      const script = document.createElement("script");
      script.src = src;
      script.async = false;
      document.body.appendChild(script);
    }
  }, [serialized]);

  return null;
}
