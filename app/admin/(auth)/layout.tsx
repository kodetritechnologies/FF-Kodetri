import type { Metadata } from "next";
import { headers } from "next/headers";
import { VyapaarShell } from "@/components/vyapaar/vyapaar-chrome";
import { isPlatformHost, normalizeHost } from "@/lib/platform/hosts";
import { getSite } from "@/lib/site";
import { resolveWebsiteContext } from "@/lib/tenant/context";

export const metadata: Metadata = { robots: { index: false, follow: false } };

// The site name comes from the database, so these pages must not be built ahead of time.
export const dynamic = "force-dynamic";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const [site, ctx, hdrs] = await Promise.all([getSite(), resolveWebsiteContext(), headers()]);
  const host = normalizeHost(hdrs.get("x-platform-host") || hdrs.get("x-forwarded-host") || hdrs.get("host"));
  const useVyapaarChrome = !site || ctx?.slug === "vyapaar" || (host ? isPlatformHost(host) : false);

  if (useVyapaarChrome) {
    return (
      <VyapaarShell currentPath="/admin/login" siteName={site?.name ?? "Kodetri Technologies"}>
        <div className="vy-section" style={{ paddingBlock: "48px 64px" }}>
          <div className="container" style={{ maxWidth: 460 }}>
            <div className="text-center mb-3">
              <span className="fw-bold fs-5" style={{ color: "#0f172a" }}>
                {site?.name ?? "Kodetri Technologies"}
              </span>
            </div>
            {children}
          </div>
        </div>
      </VyapaarShell>
    );
  }

  return (
    <main className="auth-screen">
      <div className="auth-brand">{site?.name ?? "Standalone"}</div>
      <div className="auth-card">{children}</div>
    </main>
  );
}
