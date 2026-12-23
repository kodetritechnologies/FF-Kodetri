"use client";

import type { ReactNode } from "react";
import { confirmDialog } from "@/lib/confirm";

/**
 * Submit button that asks for confirmation first, then submits the form it sits in.
 * Use for actions that cannot be undone.
 */
export function ConfirmButton({
  message,
  title = "Are you sure?",
  confirmText = "Yes, delete it",
  children,
  variant = "destructive",
  className,
  ariaLabel,
}: {
  message: string;
  title?: string;
  confirmText?: string;
  children: ReactNode;
  variant?: "destructive" | "outline";
  className?: string;
  ariaLabel?: string;
}) {
  const look = variant === "destructive" ? "btn-danger text-white" : "btn-outline-primary";
  return (
    <button
      type="submit"
      className={className ?? `btn btn-sm ${look}`}
      aria-label={ariaLabel}
      title={ariaLabel}
      onClick={async (event) => {
        const button = event.currentTarget;
        if (button.dataset.confirmed === "yes") {
          delete button.dataset.confirmed;
          return;
        }
        event.preventDefault();
        if (await confirmDialog({ title, text: message, confirmText, danger: variant === "destructive" })) {
          button.dataset.confirmed = "yes";
          button.form?.requestSubmit(button);
        }
      }}
    >
      {children}
    </button>
  );
}
