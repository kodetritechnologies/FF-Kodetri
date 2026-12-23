"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

export interface NavLink {
  id: string;
  label: string;
  href: string;
  icon: string;
  children: NavLink[];
}

const external = (href: string) => /^https?:\/\//.test(href);

function MenuLink({
  item,
  className,
  onNavigate,
}: {
  item: NavLink;
  className: string;
  onNavigate: () => void;
}) {
  const icon = item.icon ? (
    <i
      className={`${item.icon
        .split(" ")
        .map((part) => (part.startsWith("fa") || part.startsWith("bi") ? part : `bi-${part}`))
        .join(" ")} me-1`}
      aria-hidden="true"
    />
  ) : null;
  if (external(item.href)) {
    return (
      <a
        href={item.href}
        className={className}
        target="_blank"
        rel="noopener noreferrer"
        onClick={onNavigate}
      >
        {icon}
        {item.label}
      </a>
    );
  }
  return (
    <Link href={item.href} className={className} onClick={onNavigate}>
      {icon}
      {item.label}
    </Link>
  );
}

function SubMenu({ items, onNavigate }: { items: NavLink[]; onNavigate: () => void }) {
  return (
    <ul className="site-submenu list-unstyled">
      {items.map((item) => (
        <li key={item.id} className={item.children.length ? "has-children" : undefined}>
          <MenuLink item={item} className="site-submenu-link" onNavigate={onNavigate} />
          {item.children.length ? <SubMenu items={item.children} onNavigate={onNavigate} /> : null}
        </li>
      ))}
    </ul>
  );
}

/** Top bar of the public site: site name and the "Header Menu", with a toggle on small screens. */
export function SiteHeader({
  siteName,
  items,
  logo = "",
}: {
  siteName: string;
  items: NavLink[];
  logo?: string;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const close = () => setOpen(false);

  return (
    <header className="site-header">
      <nav
        className="container d-flex flex-wrap align-items-center justify-content-between py-3"
        aria-label="Main"
      >
        <Link href="/" className="site-brand" onClick={close}>
          {logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- logo from the media library
            <img src={logo} alt={siteName} className="site-logo" height={40} />
          ) : (
            siteName
          )}
        </Link>
        {items.length > 0 ? (
          <button
            type="button"
            className="site-toggler d-lg-none"
            aria-expanded={open}
            aria-controls="site-menu"
            aria-label="Menu"
            onClick={() => setOpen((value) => !value)}
          >
            <i className={`bi bi-${open ? "x-lg" : "list"}`} aria-hidden="true" />
          </button>
        ) : null}
        <ul id="site-menu" className={`site-menu list-unstyled mb-0 ${open ? "is-open" : ""}`}>
          {items.map((item) => (
            <li key={item.id} className={item.children.length ? "has-children" : undefined}>
              <MenuLink
                item={item}
                className={`site-menu-link ${pathname === item.href ? "is-active" : ""}`}
                onNavigate={close}
              />
              {item.children.length ? <SubMenu items={item.children} onNavigate={close} /> : null}
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
