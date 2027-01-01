"use client";

import Link from "next/link";
import { useState } from "react";

export interface VyapaarNavItem {
  label: string;
  href: string;
}

export function MobileNavDrawer({
  items,
  currentPath,
}: {
  items: VyapaarNavItem[];
  currentPath: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className="vy-burger"
        aria-expanded={open}
        aria-controls="vy-mobile-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        onClick={() => setOpen((v) => !v)}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
          {open ? (
            <>
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </>
          ) : (
            <>
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </>
          )}
        </svg>
      </button>

      {open ? (
        <div className="vy-mobile-drawer" id="vy-mobile-menu">
          <nav aria-label="Mobile Navigation">
            <ul>
              {items.map((item) => {
                const active = item.href === "/" ? currentPath === "/" : currentPath.startsWith(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={active ? "is-active" : undefined}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setOpen(false)}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
          <div className="vy-mobile-ctas">
            <Link href="/admin/register" className="vy-btn vy-btn--primary vy-btn--block" onClick={() => setOpen(false)}>
              Start Free Trial
            </Link>
            <Link href="/admin/login" className="vy-btn vy-btn--outline vy-btn--block" onClick={() => setOpen(false)}>
              Website Admin Login
            </Link>
          </div>
        </div>
      ) : null}
    </>
  );
}
