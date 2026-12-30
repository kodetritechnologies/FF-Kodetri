import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { BuiltinStyles } from "@/components/site/builtin-styles";
import { CustomCss } from "@/components/site/custom-css";
import { RecaptchaTags } from "@/components/site/recaptcha-tags";
import { SiteExtras } from "@/components/site/site-extras";
import { SitePopup } from "@/components/site/site-popup";
import { SiteHeader, type NavLink } from "@/components/site/site-header";
import { ThemedLayout } from "@/components/site/themed-layout";
import { StoreDock } from "@/components/store/store-dock";
import { StoreAuthHost } from "@/components/store/store-auth-host";
import { cartCount } from "@/lib/store/cart";
import { currentCustomer } from "@/lib/store/customer-auth";
import { getCurrentAdmin } from "@/lib/auth/current";
import { getMenu, menuHref, type MenuItem } from "@/lib/site/content";
import { resolveSiteIconMetadata } from "@/lib/site/favicon";
import { requestNow } from "@/lib/site/now";
import { getSite } from "@/lib/site";
import { getFooterSections, getSocialLinks } from "@/lib/site-settings";
import { isPlatformHost, normalizeHost } from "@/lib/platform/hosts";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { getWebsiteSettings } from "@/lib/website-settings";
import { resolveActiveTheme } from "@/lib/theme/loader";

// Content comes from the database and changes at any time.
export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return {
    icons: await resolveSiteIconMetadata("site"),
  };
}

function toLinks(items: MenuItem[], depth = 0): NavLink[] {
  if (depth > 5 || !Array.isArray(items)) return [];
  return items.map((item) => ({
    id: item.id,
    label: item.text,
    href: menuHref(item),
    icon: item.icon ?? "",
    children: toLinks(item.children ?? [], depth + 1),
  }));
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const ctx = await resolveWebsiteContext();
  if (!ctx) {
    const hdrs = await headers();
    const host = normalizeHost(hdrs.get("x-forwarded-host") || hdrs.get("host"));
    if (host && isPlatformHost(host)) redirect("/super-admin/login");
    notFound();
  }
  if (ctx.status === "suspended" || !ctx.adminActive) {
    return (
      <div style={{ fontFamily: "system-ui, sans-serif", maxWidth: 520, margin: "6rem auto", padding: "2rem", textAlign: "center" }}>
        <h1 style={{ fontSize: "1.5rem", marginBottom: "0.75rem" }}>Website unavailable</h1>
        <p style={{ color: "#64748b" }}>This website is currently unavailable. Please check back later.</p>
      </div>
    );
  }
  if (ctx.status === "draft") {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return (
        <div style={{ fontFamily: "system-ui, sans-serif", maxWidth: 520, margin: "6rem auto", padding: "2rem", textAlign: "center" }}>
          <h1 style={{ fontSize: "1.5rem", marginBottom: "0.75rem" }}>{ctx.name}</h1>
          <p style={{ color: "#64748b" }}>This website is currently in draft mode and not published yet.</p>
        </div>
      );
    }
  }
  if (await resolveActiveTheme()) return <ThemedLayout>{children}</ThemedLayout>;
  const [site, header, footer, sections, social, settings] = await Promise.all([
    getSite(),
    getMenu("header-menu"),
    getMenu("footer-menu"),
    getFooterSections(),
    getSocialLinks(),
    getWebsiteSettings(),
  ]);
  const isEcommerce = site?.type === "ecommerce";
  const [headerCartCount, headerCustomer] = isEcommerce
    ? await Promise.all([cartCount(), currentCustomer()])
    : [0, null];
  const siteName = site?.name ?? "Website";
  const footerLinks = toLinks(footer);

  return (
    <div className="site">
      <BuiltinStyles />
      <CustomCss />
      <a href="#main" className="visually-hidden-focusable site-skip">
        Skip to content
      </a>
      <SiteHeader
        siteName={siteName}
        items={toLinks(header)}
        logo={settings.store_logo.header_logo_light ?? ""}
        isStore={isEcommerce}
        cartCount={headerCartCount}
        customerName={headerCustomer?.name ?? ""}
      />
      <main id="main" className="site-main">
        {children}
      </main>
      <footer className="site-footer">
        <div className="container py-4">
          {sections.length > 0 ? (
            <div className="row g-4 mb-3">
              {sections.map((section) => (
                <div key={section.slug || section.title} className="col-sm-6 col-lg">
                  <div className="site-footer-title">{section.title}</div>
                  {/* Cleaned when it was saved under Footer Setting. */}
                  <div
                    className="site-footer-content mt-2"
                    dangerouslySetInnerHTML={{ __html: section.content }}
                  />
                </div>
              ))}
            </div>
          ) : null}
          {footerLinks.length > 0 ? (
            <div className="row g-4 mb-3">
              {footerLinks.map((link) => (
                <div key={link.id} className="col-6 col-md-3">
                  <Link href={link.href} className="site-footer-title">
                    {link.label}
                  </Link>
                  {link.children.length > 0 ? (
                    <ul className="list-unstyled mt-2 mb-0">
                      {link.children.map((child) => (
                        <li key={child.id}>
                          <Link href={child.href}>{child.label}</Link>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
          <div className="site-footer-bottom d-flex flex-wrap align-items-center justify-content-between gap-2">
            <span>
              &copy; {requestNow().getFullYear()} {siteName}. All rights reserved.
            </span>
            {social.length > 0 ? (
              <ul className="site-social list-unstyled d-flex gap-2 mb-0">
                {social.map((item) => (
                  <li key={item.link}>
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={item.name}
                      title={item.name}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- media library file */}
                      <img src={item.icon} alt="" width={28} height={28} loading="lazy" />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </div>
      </footer>
      <StoreDock />
      <StoreAuthHost />
      <SitePopup />
      <RecaptchaTags />
      <SiteExtras />
    </div>
  );
}
