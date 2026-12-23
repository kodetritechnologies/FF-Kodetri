"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";

export interface PlatformNavLink {
  href: string;
  label: string;
  icon: string;
  exact?: boolean;
}

export function PlatformShell({
  brand,
  badge,
  userName,
  userEmail,
  nav,
  signOut,
  footerLink,
  children,
}: {
  brand: string;
  badge: string;
  userName: string;
  userEmail: string;
  nav: PlatformNavLink[];
  signOut: ReactNode;
  footerLink?: { href: string; label: string };
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const initials = (userName || userEmail || "U")
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");

  const activeNav = nav.find((item) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`),
  );

  function toggleSidebar() {
    if (window.matchMedia("(min-width: 992px)").matches) setCollapsed((v) => !v);
    else setMobileOpen((v) => !v);
  }

  return (
    <div className={`app-frame ${collapsed ? "is-collapsed" : ""}`}>
      <aside className={`sidebar sidebar-dark sidebar-fixed app-sidebar ${mobileOpen ? "show" : ""}`}>
        <div className="sidebar-header">
          <Link href={nav[0]?.href ?? "/"} className="sidebar-brand" title={brand}>
            {brand}
          </Link>
          <span className="badge bg-warning text-dark sidebar-role-badge">{badge}</span>
          <button
            type="button"
            className="btn-close btn-close-white d-lg-none ms-1"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          />
        </div>

        <ul className="sidebar-nav p-2 flex-grow-1">
          {nav.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href} className="nav-item mb-1">
                <Link
                  href={item.href}
                  className={`nav-link d-flex align-items-center gap-2 ${active ? "active" : ""}`}
                  onClick={() => setMobileOpen(false)}
                >
                  <i className={`nav-icon bi bi-${item.icon}`} aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>

        {footerLink ? (
          <div className="p-3 border-top border-light border-opacity-10 small">
            <Link href={footerLink.href} className="text-decoration-none text-light opacity-75">
              <i className="bi bi-arrow-left-right me-2" aria-hidden="true" />
              {footerLink.label}
            </Link>
          </div>
        ) : null}
      </aside>

      {mobileOpen ? (
        <div
          className="sidebar-backdrop fade show d-lg-none"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      ) : null}

      <div className="wrapper d-flex flex-column min-vh-100">
        <header className="header header-sticky app-header">
          <div className="container-fluid app-header-inner px-3 px-lg-4">
            <button
              type="button"
              className="btn btn-link header-toggler border-0"
              aria-label="Toggle menu"
              onClick={toggleSidebar}
            >
              <i className="bi bi-list fs-5" aria-hidden="true" />
            </button>

            <div className="d-flex align-items-center gap-2 min-w-0">
              <span className="fw-semibold text-body text-truncate">
                {activeNav?.label ?? badge}
              </span>
            </div>

            <div className="ms-auto d-flex align-items-center gap-2 gap-sm-3 flex-shrink-0">
              <div className="d-none d-sm-block text-end lh-sm">
                <div className="small fw-semibold text-body text-nowrap">{userName}</div>
                <div className="text-body-secondary text-nowrap" style={{ fontSize: "0.75rem" }}>
                  {userEmail}
                </div>
              </div>
              <span className="avatar-initials flex-shrink-0">{initials}</span>
              <span className="app-header-sep d-none d-sm-inline-block" aria-hidden="true" />
              <div className="flex-shrink-0 text-nowrap">{signOut}</div>
            </div>
          </div>
        </header>

        <main className="body flex-grow-1 p-3 p-md-4">
          <div className="container-fluid px-0">{children}</div>
        </main>
      </div>
    </div>
  );
}
