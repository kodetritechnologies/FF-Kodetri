"use client";

import { useEffect, type ReactNode } from "react";

/** A simple centred dialog. Closes on Escape or a click outside. */
export function Modal({
  title,
  onClose,
  children,
  footer,
  maxWidth = 520,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer: ReactNode;
  maxWidth?: number;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="modal-backdrop-lite"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="card shadow w-100" style={{ maxWidth }} role="dialog" aria-modal="true" aria-label={title}>
        <div className="card-header bg-white d-flex align-items-center justify-content-between">
          <span className="fw-semibold fs-6">{title}</span>
          <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
        </div>
        <div className="card-body u-stack" style={{ maxHeight: "calc(100vh - 220px)", overflowY: "auto" }}>
          {children}
        </div>
        <div className="card-footer bg-white d-flex justify-content-end gap-2">{footer}</div>
      </div>
    </div>
  );
}
