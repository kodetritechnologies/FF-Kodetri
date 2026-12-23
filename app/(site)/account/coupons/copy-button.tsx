"use client";

import { useState } from "react";

export function CopyCodeButton({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback
    }
  };

  return (
    <button
      type="button"
      className={`btn btn-sm ${copied ? "btn-success" : "btn-outline-primary"}`}
      onClick={handleCopy}
    >
      <i className={`bi bi-${copied ? "check2" : "clipboard"} me-1`} aria-hidden="true" />
      {copied ? "Copied" : "Copy Code"}
    </button>
  );
}

