"use client";

import { useState, useTransition, type ReactNode } from "react";

export interface InlineActionResult {
  ok: boolean;
  error?: string;
}

/**
 * Two-click inline delete confirmation button usable across Super Admin tables.
 * Displays a compact inline error alert if deletion is blocked server-side.
 */
export function InlineDeleteButton({
  id,
  onDelete,
  label = "Delete",
  ariaLabel,
  title,
}: {
  id: string;
  onDelete: (id: string) => Promise<InlineActionResult>;
  label?: ReactNode;
  ariaLabel?: string;
  title?: string;
}) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  if (!confirming) {
    return (
      <div className="d-inline-flex flex-column align-items-end gap-1">
        <button
          type="button"
          className="btn btn-outline-danger btn-sm"
          disabled={pending}
          aria-label={ariaLabel}
          title={title}
          onClick={() => {
            setError("");
            setConfirming(true);
          }}
        >
          {label}
        </button>
        {error ? <span className="small text-danger">{error}</span> : null}
      </div>
    );
  }

  return (
    <div className="d-inline-flex align-items-center gap-1">
      <button
        type="button"
        className="btn btn-danger btn-sm"
        disabled={pending}
        onClick={() => {
          startTransition(async () => {
            const res = await onDelete(id);
            setConfirming(false);
            if (!res.ok) setError(res.error || "Unable to delete.");
          });
        }}
      >
        {pending ? "..." : "Confirm"}
      </button>
      <button
        type="button"
        className="btn btn-outline-secondary btn-sm"
        disabled={pending}
        onClick={() => setConfirming(false)}
      >
        Cancel
      </button>
    </div>
  );
}
