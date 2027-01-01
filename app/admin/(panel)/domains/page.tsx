import type { Metadata } from "next";
import { headers } from "next/headers";
import { PageHeader } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getDnsSetupGuideInfo } from "@/lib/platform/domains";
import { effectivePrimaryDomain, platformDomainFor, websiteOrigin } from "@/lib/platform/hosts";
import { getSite } from "@/lib/site";
import { Domain } from "@/models/Domain";
import { Website } from "@/models/Website";
import { AdminDomainsClient, type AdminDomainRow } from "./domains-client";

export const metadata: Metadata = { title: "Custom Domains" };
export const dynamic = "force-dynamic";

export default async function AdminDomainsPage() {
  const admin = await requirePermission("Setting", "view");
  const readOnly = !can(admin.access, "Setting", "update");

  await connectDb();
  const reqHost = (await headers()).get("x-site-host") || (await headers()).get("host");
  const [siteSettings, website, domainDocs, dnsGuide] = await Promise.all([
    getSite(),
    Website.findById(admin.websiteId).select("slug primary_domain name").lean(),
    Domain.find({ website_id: admin.websiteId }).sort({ created_at: -1 }).lean(),
    getDnsSetupGuideInfo(),
  ]);

  const slug = website?.slug || "site";
  const primaryDomain = effectivePrimaryDomain(slug, website?.primary_domain, reqHost);
  const platformSubdomain = platformDomainFor(slug, reqHost);
  const siteUrl = websiteOrigin(primaryDomain, reqHost);

  const rows: AdminDomainRow[] = domainDocs.map((d) => ({
    id: String(d._id),
    domain: d.domain,
    verificationToken: d.verification_token,
    verificationStatus: d.verification_status,
    sslStatus: d.ssl_status,
    vercelVerified: Boolean(d.vercel_verified),
    vercelMisconfigured: Boolean(d.vercel_misconfigured),
    recommendedIpv4: d.recommended_ipv4 || "",
    recommendedCname: d.recommended_cname || "",
    vercelChallenge:
      d.vercel_challenge && typeof d.vercel_challenge === "object"
        ? (d.vercel_challenge as { type: string; domain: string; value: string })
        : null,
    lastCheckedAt: d.last_checked_at ? new Date(d.last_checked_at).toISOString() : null,
    lastError: d.last_error || "",
  }));

  return (
    <>
      <PageHeader
        title="Custom Domains & DNS"
        description={
          readOnly
            ? "View your connected custom domains and DNS settings."
            : "Connect your own GoDaddy, Hostinger, or Cloudflare domain to your website and admin panel."
        }
      />

      <AdminDomainsClient
        siteName={siteSettings?.name || website?.name || "Your Website"}
        siteUrl={siteUrl}
        primaryDomain={primaryDomain}
        platformSubdomain={platformSubdomain}
        domains={rows}
        dnsGuide={{
          vercelEnabled: dnsGuide.vercelEnabled,
          ipv4: dnsGuide.ipv4,
          cname: dnsGuide.cname,
          platformRoot: dnsGuide.platformRoot,
        }}
        readOnly={readOnly}
      />
    </>
  );
}
