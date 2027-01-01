import "./vyapaar.css";
import { Plus_Jakarta_Sans } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import { MobileNavDrawer, type VyapaarNavItem } from "./mobile-nav";

const vyapaarFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-vyapaar",
});

export const VYAPAAR_NAV_ITEMS: VyapaarNavItem[] = [
  { label: "Home", href: "/" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "Services", href: "/services" },
  { label: "Portfolio", href: "/portfolio" },
  { label: "Pricing", href: "/pricing" },
  { label: "Contact", href: "/contact" },
];

export function VyapaarHeader({
  currentPath = "/",
  siteName = "Kodetri Technologies",
}: {
  currentPath?: string;
  siteName?: string;
}) {
  return (
    <header className="vy-header">
      <div className="vy-container">
        <div className="vy-header__bar">
          <Link href="/" className="vy-brand" aria-label={`${siteName} Home`}>
            <svg width="34" height="34" viewBox="0 0 32 32" fill="none" aria-hidden="true">
              <rect width="32" height="32" rx="9" fill="#0F172A" />
              <path d="M9 8V24M14 16L22 8M15 15L23 24" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="23" cy="9" r="2.3" fill="#2563EB" />
            </svg>
            <span className="vy-brand__text">
              <span className="vy-brand__name">
                Kodetri<span>Technologies</span>
              </span>
              <span className="vy-brand__sub">Website &amp; Online Store Builder</span>
            </span>
          </Link>

          <nav aria-label="Primary Navigation">
            <ul className="vy-nav">
              {VYAPAAR_NAV_ITEMS.map((item) => {
                const active = item.href === "/" ? currentPath === "/" : currentPath.startsWith(item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      className={active ? "is-active" : undefined}
                      aria-current={active ? "page" : undefined}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="vy-header__actions">
            <Link href="/admin/login" className="vy-btn vy-btn--outline vy-btn--sm">
              Website Admin
            </Link>
            <Link href="/admin/register" className="vy-btn vy-btn--primary vy-btn--sm">
              Start Free Trial
            </Link>
          </div>

          <MobileNavDrawer items={VYAPAAR_NAV_ITEMS} currentPath={currentPath} />
        </div>
      </div>
    </header>
  );
}

export function VyapaarFooter() {
  return (
    <footer className="vy-footer">
      <div className="vy-container">
        <div className="vy-footer__grid">
          <div>
            <Link href="/" className="vy-brand" style={{ marginBottom: 12 }}>
              <svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
                <rect width="32" height="32" rx="9" fill="#FFFFFF" fillOpacity="0.14" />
                <path d="M9 8V24M14 16L22 8M15 15L23 24" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="23" cy="9" r="2.3" fill="#60A5FA" />
              </svg>
              <span className="vy-brand__text">
                <span className="vy-brand__name" style={{ color: "#FFFFFF" }}>
                  Kodetri<span style={{ color: "#93C5FD" }}>Technologies</span>
                </span>
                <span className="vy-brand__sub" style={{ color: "#CBD5E1" }}>
                  Websites &amp; Online Stores for Small Businesses
                </span>
              </span>
            </Link>
            <p style={{ fontSize: "0.92rem", color: "#CBD5E1", maxWidth: "36ch", marginBottom: 0 }}>
              Create your business website or online store with ready industry designs, custom domain support, and your own admin dashboard.
            </p>
          </div>

          <div>
            <p className="vy-footer__heading">Explore</p>
            <ul className="vy-footer__links">
              <li><Link href="/">Home</Link></li>
              <li><Link href="/how-it-works">How It Works</Link></li>
              <li><Link href="/services">Services</Link></li>
              <li><Link href="/portfolio">Portfolio</Link></li>
              <li><Link href="/pricing">Pricing</Link></li>
              <li><Link href="/about">About</Link></li>
              <li><Link href="/contact">Contact</Link></li>
            </ul>
          </div>

          <div>
            <p className="vy-footer__heading">Platform</p>
            <ul className="vy-footer__links">
              <li><Link href="/admin/register">Register Website</Link></li>
              <li><Link href="/admin/login">Website Admin Login</Link></li>
              <li><Link href="/how-it-works#custom-domain">Custom Domain Setup</Link></li>
              <li><Link href="/faq/kodetri-qa">Common Questions</Link></li>
            </ul>
          </div>

          <div>
            <p className="vy-footer__heading">Contact</p>
            <ul className="vy-footer__links">
              <li>
                <strong>Email:</strong>{" "}
                <a href="mailto:info@kodetri.com">info@kodetri.com</a>
              </li>
              <li>
                <strong>Phone:</strong>{" "}
                <a href="tel:+916266021949">+91 62660 21949</a>
              </li>
              <li><strong>Office:</strong> Indore, Madhya Pradesh, India</li>
              <li><strong>Hours:</strong> Mon – Sat, 10:00 AM – 7:00 PM IST</li>
            </ul>
          </div>
        </div>

        <div className="vy-footer__bottom">
          <span>© 2027 Kodetri Technologies. All rights reserved.</span>
          <span>Vyapaar Platform · India</span>
        </div>
      </div>
    </footer>
  );
}

export function VyapaarShell({
  currentPath = "/",
  siteName = "Kodetri Technologies",
  children,
}: {
  currentPath?: string;
  siteName?: string;
  children: ReactNode;
}) {
  return (
    <div className={`${vyapaarFont.className} ${vyapaarFont.variable} vy-root`}>
      <a href="#main-content" className="vy-skip">
        Skip to content
      </a>
      <VyapaarHeader currentPath={currentPath} siteName={siteName} />
      <main id="main-content" className="vy-main">
        {children}
      </main>
      <VyapaarFooter />
    </div>
  );
}
