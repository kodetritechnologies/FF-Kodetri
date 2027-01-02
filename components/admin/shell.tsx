"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CuiIcon, Icon } from "@/components/ui/icon";
import { NAV, allNavLinks, allSettingsLinks, type ModuleNavItem, type NavSection } from "@/lib/admin/nav";
import type { AdminUiStyleId } from "@/lib/admin/palette";
import { searchContentAction, type SearchHit } from "@/lib/admin/search-action";
import { SettingsPanel } from "./settings-panel";
import { NotificationBell } from "./notification-bell";
import { ClearCacheButton } from "@/app/admin/(panel)/setting/seo-health/clear-cache";
import type { BellEntry } from "@/lib/notifications/inbox";

/** CoreUI icons by name; "bi:<name>" is a Bootstrap Icons name (used by Module Builder modules). */
function NavIcon({ name }: { name: string }) {
  if (name.startsWith("bi:")) return <i className={`nav-icon bi bi-${name.slice(3)}`} aria-hidden="true" />;
  return <CuiIcon name={name} className="nav-icon" />;
}

const NO_MODULES: ModuleNavItem[] = [];

/** The fixed menu with the Module Builder modules added to their sections. */
function withModules(moduleNav: ModuleNavItem[]): NavSection[] {
  const sections = NAV.map((section) => ({ ...section, items: [...section.items] }));
  for (const entry of moduleNav) {
    const section = sections.find((item) => item.title === entry.section);
    if (section) section.items.push(entry.item);
    else sections.push({ title: entry.section, items: [entry.item] });
  }
  return sections;
}

function isActive(pathname: string, href: string): boolean {
  return href === "/admin"
    ? pathname === "/admin"
    : pathname === href || pathname.startsWith(href + "/");
}

/** A header dropdown that closes when you click elsewhere or press Escape. */
function Dropdown({
  label,
  toggle,
  children,
  menuClassName = "",
  btnClassName = "nav-link btn btn-link p-1 border-0",
}: {
  label: string;
  toggle: ReactNode;
  children: ReactNode;
  menuClassName?: string;
  btnClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <li className="nav-item dropdown position-relative d-flex align-items-center" ref={ref}>
      <button
        type="button"
        className={btnClassName}
        aria-label={label}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {toggle}
      </button>
      <div
        className={`dropdown-menu dropdown-menu-end ${open ? "show" : ""} ${menuClassName}`}
        style={{ position: "absolute", right: 0, top: "100%" }}
        onClick={() => setOpen(false)}
      >
        {children}
      </div>
    </li>
  );
}

export function AdminShell({
  siteName,
  siteLogo = "",
  siteUrl,
  adminName,
  adminEmail,
  adminAvatar = "",
  roleName,
  uiDesign = "classic",
  impersonated = false,
  impersonatedBy = "",
  allowed,
  moduleNav = NO_MODULES,
  signOut,
  bell,
  now,
  children,
}: {
  siteName: string;
  /** Uploaded logo from Website Setting → Admin Panel Logo / Header Logo. */
  siteLogo?: string;
  siteUrl: string;
  adminName: string;
  adminEmail: string;
  /** Profile photo address, or empty for initials. */
  adminAvatar?: string;
  roleName: string;
  uiDesign?: AdminUiStyleId;
  /** True when opened from Super Admin impersonation/SSO. */
  impersonated?: boolean;
  /** Super Admin email that started the impersonation session. */
  impersonatedBy?: string;
  /** Menu links this admin may see, worked out on the server. */
  allowed: string[];
  /** Sidebar entries of the Module Builder modules this admin may see. */
  moduleNav?: ModuleNavItem[];
  signOut: ReactNode;
  /** The header bell's starting state; it then updates live. */
  bell: { unread: number; items: BellEntry[] };
  /** Request time, for "5 mins ago". */
  now: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  const [sidebarSearch, setSidebarSearch] = useState("");
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  const visible = useMemo(() => new Set(allowed), [allowed]);

  const sections = useMemo(() => {
    const term = sidebarSearch.trim().toLowerCase();
    const matches = (label: string) => !term || label.toLowerCase().includes(term);
    return withModules(moduleNav).map((section) => ({
      ...section,
      items: section.items
        .map((item) => {
          if (item.children) {
            const children = item.children.filter(
              (child) => visible.has(child.href) && (matches(child.label) || matches(item.label)),
            );
            return children.length ? { ...item, children } : null;
          }
          return item.href && visible.has(item.href) && matches(item.label) ? item : null;
        })
        .filter((item): item is NonNullable<typeof item> => item !== null),
    })).filter((section) => section.items.length > 0);
  }, [sidebarSearch, visible, moduleNav]);

  const menuMatches = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return [];
    const moduleLinks = moduleNav.flatMap(({ item }) => (item.children ? item.children : item.href ? [{ href: item.href, label: item.label }] : []));
    return [...allNavLinks(), ...allSettingsLinks(), ...moduleLinks]
      .filter((link) => visible.has(link.href) && link.label.toLowerCase().includes(term))
      .slice(0, 6)
      .map((link) => ({ label: link.label, href: link.href, kind: "Menu" }));
  }, [search, visible, moduleNav]);

  // Pages, blogs and FAQs whose title matches, fetched after a pause in typing.
  const [contentHits, setContentHits] = useState<{ term: string; hits: SearchHit[] }>({
    term: "",
    hits: [],
  });
  useEffect(() => {
    const term = search.trim();
    if (term.length < 2) return;
    const timer = window.setTimeout(async () => {
      const hits = await searchContentAction(term).catch(() => []);
      setContentHits({ term, hits });
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Results for an older search term are not shown.
  const suggestions = [
    ...menuMatches,
    ...(contentHits.term === search.trim() ? contentHits.hits : []),
  ];

  const initials =
    adminName
      .split(/\s+/)
      .map((part) => part[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "A";

  const domain = siteUrl.replace(/^https?:\/\//, "");

  function toggleSidebar() {
    if (window.matchMedia("(min-width: 992px)").matches) setCollapsed((value) => !value);
    else setMobileOpen((value) => !value);
  }

  return (
    <div className={`app-frame ${collapsed ? "is-collapsed" : ""}`} data-admin-ui={uiDesign}>
      <div
        className={`sidebar sidebar-fixed border-end app-sidebar ${mobileOpen ? "show" : ""}`}
        id="sidebar"
      >
        <div className="sidebar-header justify-content-center position-relative">
          <Link
            href="/admin"
            className="sidebar-brand d-flex align-items-center justify-content-center text-center px-2"
            title={siteName}
          >
            {siteLogo ? (
              // eslint-disable-next-line @next/next/no-img-element -- media library logo saved in Website Setting
              <img src={siteLogo} alt={siteName} className="sidebar-brand-logo" />
            ) : (
              siteName
            )}
          </Link>
          <button
            type="button"
            className="btn-close btn-close-white d-lg-none position-absolute end-0 me-2"
            aria-label="Close menu"
            onClick={() => setMobileOpen(false)}
          />
        </div>

        <div className="p-2 sidebar-search">
          <input
            type="text"
            className="form-control"
            placeholder="Search"
            aria-label="Search menu"
            value={sidebarSearch}
            onChange={(event) => setSidebarSearch(event.target.value)}
          />
        </div>

        <ul className="sidebar-nav" aria-label="Main">
          {sections.length === 0 ? <li className="nav-title">No menu items match</li> : null}
          {sections.map((section) => (
            <SectionItems key={section.title || "top"} title={section.title}>
              {section.items.map((item) => {
                if (item.children) {
                  const hasActive = item.children.some((child) => isActive(pathname, child.href));
                  const open = openGroups[item.label] ?? (hasActive || sidebarSearch.trim() !== "");
                  return (
                    <li key={item.label} className={`nav-group ${open ? "show" : ""}`}>
                      <a
                        className="nav-link nav-group-toggle"
                        href="#"
                        role="button"
                        aria-expanded={open}
                        onClick={(event) => {
                          event.preventDefault();
                          setOpenGroups((groups) => ({ ...groups, [item.label]: !open }));
                        }}
                      >
                        <NavIcon name={item.icon} />
                        {item.label}
                      </a>
                      <ul className="nav-group-items compact">
                        {item.children.map((child) => {
                          // Among sibling links (All Forms, Add Form…) only the closest match is active.
                          const best = item
                            .children!.filter((sibling) => isActive(pathname, sibling.href))
                            .sort((a, b) => b.href.length - a.href.length)[0];
                          const active = best?.href === child.href;
                          return (
                            <li key={child.href} className="nav-item">
                              <Link
                                href={child.href}
                                className={`nav-link ${active ? "active" : ""}`}
                                aria-current={active ? "page" : undefined}
                                onClick={() => setMobileOpen(false)}
                              >
                                <span className="nav-icon">
                                  <span className="nav-icon-bullet" />
                                </span>
                                {child.label}
                                {child.live ? <span className="live-dot" aria-hidden="true" /> : null}
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </li>
                  );
                }
                const active = isActive(pathname, item.href!);
                return (
                  <li key={item.href} className="nav-item">
                    <Link
                      href={item.href!}
                      className={`nav-link ${active ? "active" : ""}`}
                      aria-current={active ? "page" : undefined}
                      onClick={() => setMobileOpen(false)}
                    >
                      <NavIcon name={item.icon} />
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </SectionItems>
          ))}
        </ul>
      </div>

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
              className="btn btn-link header-toggler border-0"
              type="button"
              aria-label="Toggle menu"
              onClick={toggleSidebar}
            >
              <CuiIcon name="cil-menu" className="icon icon-lg" />
            </button>

            <form
              className="position-relative header-search d-none d-md-block"
              role="search"
              onSubmit={(event) => {
                event.preventDefault();
                if (suggestions[0]) {
                  router.push(suggestions[0].href);
                  setSearch("");
                }
              }}
            >
              <div className="input-group">
                <input
                  type="text"
                  className="form-control"
                  placeholder="Search menu, pages, blogs..."
                  aria-label="Search the admin panel"
                  autoComplete="off"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 150)}
                />
                <span className="input-group-text">
                  <Icon name="search" />
                </span>
              </div>
              {searchFocused && search.trim() ? (
                <ul
                  className="list-group position-absolute w-100 shadow-sm"
                  style={{ zIndex: 1000, top: "100%" }}
                >
                  {suggestions.length === 0 ? (
                    <li className="list-group-item text-body-secondary">No matches</li>
                  ) : (
                    suggestions.map((link) => (
                      <li key={link.href} className="list-group-item list-group-item-action p-0">
                        <Link
                          href={link.href}
                          className="d-flex justify-content-between align-items-center gap-2 px-3 py-2 text-decoration-none text-body"
                          onClick={() => setSearch("")}
                        >
                          <span className="text-truncate">{link.label}</span>
                          <span className="badge bg-light text-body-secondary border">
                            {link.kind}
                          </span>
                        </Link>
                      </li>
                    ))
                  )}
                </ul>
              ) : null}
            </form>

            <div className="ms-auto d-flex align-items-center gap-2 gap-sm-3 flex-shrink-0">
              {impersonated ? (
                <form
                  action="/api/admin/exit-impersonation"
                  method="POST"
                  className="d-flex align-items-center flex-shrink-0"
                >
                  <button
                    type="submit"
                    className="btn btn-primary btn-sm rounded-pill back-super-admin-btn d-inline-flex align-items-center gap-1 text-nowrap"
                    title={
                      impersonatedBy
                        ? `Impersonating via ${impersonatedBy} — Return to Super Admin`
                        : "Return to Super Admin"
                    }
                  >
                    <Icon name="arrow-left-circle" />
                    <span className="d-none d-sm-inline">Back to Super Admin</span>
                    <span className="d-inline d-sm-none">Super Admin</span>
                  </button>
                </form>
              ) : null}

              {visible.has("/admin/setting/seo-health") ? (
                <div className="d-none d-md-flex align-items-center flex-shrink-0">
                  <ClearCacheButton className="btn btn-sm clear-cache-btn d-inline-flex align-items-center text-nowrap" />
                </div>
              ) : null}

              <a
                href={siteUrl || "/"}
                target="_blank"
                rel="noreferrer"
                className="site-badge d-none d-sm-inline-flex"
              >
                <CuiIcon name="cil-globe-alt" className="icon icon-lg flex-shrink-0" />
                <span>
                  <span className="site-name">{siteName}</span>
                  <span className="site-domain">{domain}</span>
                </span>
              </a>

              <span className="app-header-sep d-none d-sm-inline-block" aria-hidden="true" />

              <ul className="header-nav d-flex align-items-center gap-1 mb-0 flex-shrink-0">
                <SettingsPanel visible={visible} />
                <NotificationBell initial={bell} now={now} />
                <li className="nav-item d-flex align-items-center mx-1">
                  <span className="app-header-sep" aria-hidden="true" />
                </li>
                <Dropdown
                  label="Account menu"
                  btnClassName="header-icon-btn account-menu-btn"
                  menuClassName="account-menu-dropdown"
                  toggle={
                    adminAvatar ? (
                      // eslint-disable-next-line @next/next/no-img-element -- the admin's own photo, served by /media
                      <img src={adminAvatar} alt="" className="avatar-photo" />
                    ) : (
                      <span className="avatar-initials">{initials}</span>
                    )
                  }
                >
                  <>
                    <div className="account-menu-header">
                      <div className="fw-semibold text-body text-truncate">{adminName}</div>
                      <div className="small text-body-secondary">{roleName}</div>
                      <div className="small text-body-secondary text-truncate">{adminEmail}</div>
                    </div>
                    <div className="py-1">
                      <Link className="dropdown-item" href="/admin/profile">
                        <Icon name="person" className="me-2" /> Profile
                      </Link>
                      {visible.has("/admin/settings") ? (
                        <Link className="dropdown-item" href="/admin/settings">
                          <Icon name="gear" className="me-2" /> Settings
                        </Link>
                      ) : null}
                    </div>
                    <div className="dropdown-divider my-0" />
                    <div className="py-1">{signOut}</div>
                  </>
                </Dropdown>
              </ul>
            </div>
          </div>
        </header>

        <div className="body flex-grow-1">
          <div className="container-fluid px-3 mb-3">{children}</div>
        </div>
      </div>
    </div>
  );
}

function SectionItems({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      {title ? <li className="nav-title">{title}</li> : null}
      {children}
    </>
  );
}
