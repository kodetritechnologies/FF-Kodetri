"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export function MenuButton({ label, items }: { label: string; items: Array<{ href: string; label: string; icon: string }> }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === "Escape" : !ref.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="dropdown" ref={ref}>
      <button type="button" className="btn btn-light border dropdown-toggle fw-semibold" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {label}
      </button>
      <ul className={`dropdown-menu ${open ? "show" : ""}`}>
        {items.map((item) => (
          <li key={item.href}>
            <Link className="dropdown-item" href={item.href} onClick={() => setOpen(false)}>
              <i className={`bi bi-${item.icon} me-2`} aria-hidden="true" /> {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
