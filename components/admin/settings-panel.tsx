"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CuiIcon } from "@/components/ui/icon";
import { SETTINGS_MENU } from "@/lib/admin/nav";

/** The gear icon in the header and the "Website Settings" panel it opens from the right. */
export function SettingsPanel({ visible }: { visible: Set<string> }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [portalHost, setPortalHost] = useState<HTMLElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const groups = useMemo(() => {
    const term = search.trim().toLowerCase();
    return SETTINGS_MENU.map((group) => ({
      title: group.title,
      items: group.items.filter(
        (item) =>
          visible.has(item.href) &&
          (!term ||
            item.label.toLowerCase().includes(term) ||
            item.keywords.some((word) => word.includes(term))),
      ),
    })).filter((group) => group.items.length > 0);
  }, [search, visible]);

  // Mount portal onto the nearest `.app-frame` so `backdrop-filter` on `.app-header` never clips fixed drawer geometry,
  // while still inheriting all `[data-admin-ui]` and `--brand-*` palette tokens.
  useEffect(() => {
    const host = triggerRef.current?.closest(".app-frame");
    if (host instanceof HTMLElement) {
      setPortalHost(host);
    }
  }, []);

  // Close on Escape, and when the page changes.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const [shownPath, setShownPath] = useState(pathname);
  if (shownPath !== pathname) {
    setShownPath(pathname);
    setOpen(false);
  }

  if (!SETTINGS_MENU.some((group) => group.items.some((item) => visible.has(item.href))))
    return null;

  const drawerMarkup = (
    <>
      {open ? (
        <div className="offcanvas-backdrop fade show" onClick={() => setOpen(false)} />
      ) : null}
      <div
        className={`offcanvas offcanvas-end settings-drawer ${open ? "show" : ""}`}
        style={{ width: 320, maxWidth: "85vw", visibility: open ? "visible" : "hidden" }}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-panel-title"
      >
        <div className="offcanvas-header pt-3 pb-2">
          <h5 className="offcanvas-title mb-0 fw-bold" id="settings-panel-title">
            Website Settings
          </h5>
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => setOpen(false)}
          />
        </div>
        <div className="offcanvas-body settings-menu">
          <div className="mb-3 px-1">
            <div className="input-group settings-search-group">
              <span className="input-group-text border-end-0">
                <CuiIcon name="cil-search" className="icon icon-sm" />
              </span>
              <input
                type="search"
                className="form-control border-start-0 settings-search-input"
                placeholder="Search settings..."
                aria-label="Search settings"
                autoComplete="off"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
            </div>
          </div>
          {groups.length === 0 ? (
            <p className="small text-body-secondary px-2">No settings match.</p>
          ) : null}
          {groups.map((group) => (
            <div key={group.title}>
              <h6 className="settings-menu-header">{group.title}</h6>
              <div className="list-group list-group-flush settings-menu-list">
                {group.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`settings-menu-item d-flex align-items-center ${pathname === item.href.split("?")[0] ? "active" : ""}`}
                  >
                    {item.icon.startsWith("bi:") ? (
                      <i
                        className={`bi bi-${item.icon.slice(3)} settings-menu-icon me-2 d-inline-flex align-items-center justify-content-center`}
                        aria-hidden="true"
                      />
                    ) : (
                      <CuiIcon name={item.icon} className="settings-menu-icon me-2" />
                    )}
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );

  return (
    <>
      <li className="nav-item d-flex align-items-center">
        <button
          ref={triggerRef}
          type="button"
          className="header-icon-btn"
          title="Settings"
          aria-label="Website settings"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        >
          <CuiIcon name="cil-settings" className="icon icon-lg" />
        </button>
      </li>
      {portalHost ? createPortal(drawerMarkup, portalHost) : drawerMarkup}
    </>
  );
}
