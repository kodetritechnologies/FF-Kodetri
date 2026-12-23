"use client";

import { useState } from "react";
import { clearCacheAction } from "@/lib/cache-actions";
import { toast } from "@/lib/confirm";
import { CuiIcon } from "@/components/ui/icon";

/** Empties the website's data cache so every page is built fresh on its next visit. */
export function ClearCacheButton({ className = "btn btn-outline-danger" }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className={className}
      title="Clear Cache"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const result = await clearCacheAction().catch(() => ({ ok: false, message: "Failed to clear cache." }));
        setBusy(false);
        toast(result.ok ? "success" : "error", result.message);
      }}
    >
      {busy ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : <CuiIcon name="cil-reload" className="icon me-1" />}
      Clear Cache
    </button>
  );
}
