import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { PageHeader } from "@/components/admin/page-header";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { effectivePrimaryDomain, websiteOrigin } from "@/lib/platform/hosts";
import { listWebsitePlans } from "@/lib/platform/plans";
import { enabledPlatformGateways, platformMailConfig } from "@/lib/platform/settings";
import { installedThemes } from "@/lib/theme/loader";
import { Admin } from "@/models/Admin";
import { Domain } from "@/models/Domain";
import { Website } from "@/models/Website";
import { superOpenSiteAdminAction } from "./actions";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

function Stat({
  label,
  value,
  hint,
  href,
  icon,
  tone,
}: {
  label: string;
  value: number;
  hint?: string;
  href?: string;
  icon: string;
  tone: string;
}) {
  const card = (
    <div className="card h-100">
      <div className="card-body d-flex align-items-center gap-3">
        <div className={`rounded p-3 text-white bg-${tone}`}>
          <i className={`bi bi-${icon} fs-4`} aria-hidden="true" />
        </div>
        <div>
          <div className="fs-4 fw-semibold lh-1">{value}</div>
          <div className="text-body-secondary text-uppercase fw-semibold small mt-1">{label}</div>
          {hint ? <div className="text-body-secondary small">{hint}</div> : null}
        </div>
      </div>
    </div>
  );
  return (
    <div className="col-sm-6 col-xl-3">
      {href ? (
        <Link href={href} className="text-decoration-none text-reset d-block h-100">
          {card}
        </Link>
      ) : (
        card
      )}
    </div>
  );
}

export default async function SuperAdminDashboardPage() {
  const user = await requireSuperAdmin();
  await connectDb();
  const reqHost = (await headers()).get("x-platform-host") || (await headers()).get("host");

  const [
    totalAdmins,
    activeAdmins,
    totalWebsites,
    activeWebsites,
    suspendedWebsites,
    totalDomains,
    verifiedDomains,
    recentWebsites,
    admins,
    platformSmtp,
    platformGateways,
    activePlans,
  ] = await Promise.all([
    Admin.countDocuments({ deleted_at: null }).setOptions({ skipWebsiteScope: true }),
    Admin.countDocuments({ status: "active", deleted_at: null }).setOptions({ skipWebsiteScope: true }),
    Website.countDocuments({}),
    Website.countDocuments({ status: "active" }),
    Website.countDocuments({ status: "suspended" }),
    Domain.countDocuments({}),
    Domain.countDocuments({ verification_status: "verified" }),
    Website.find({}).sort({ created_at: -1 }).limit(8).lean(),
    Admin.find({ deleted_at: null })
      .select("_id first_name last_name email status website_id is_primary")
      .setOptions({ skipWebsiteScope: true })
      .lean(),
    platformMailConfig(getEnv()),
    enabledPlatformGateways(),
    listWebsitePlans({ activeOnly: true }),
  ]);

  const adminById = new Map(admins.map((a) => [String(a._id), a]));
  const primaryBySite = new Map<string, (typeof admins)[number]>();
  for (const a of admins) {
    const key = String((a as unknown as { website_id?: unknown }).website_id ?? "");
    if (!key) continue;
    const cur = primaryBySite.get(key);
    if (!cur || a.is_primary) primaryBySite.set(key, a);
  }
  const themes = installedThemes();

  return (
    <>
      <PageHeader
        title={`Welcome, ${user.name}`}
        description="Central platform control — manage Website Admins, Websites, Domains, and Admin Panels."
        action={
          <div className="d-flex gap-2">
            <Link href="/super-admin/admins/new" className="btn btn-outline-primary btn-sm">
              + New Admin
            </Link>
            <Link href="/super-admin/websites/new" className="btn btn-primary btn-sm">
              + New Website
            </Link>
          </div>
        }
      />

      <div className="row g-3 mb-4">
        <Stat
          label="Admins"
          value={totalAdmins}
          hint={`${activeAdmins} active`}
          href="/super-admin/admins"
          icon="people"
          tone="primary"
        />
        <Stat
          label="Websites"
          value={totalWebsites}
          hint={`${activeWebsites} active · ${suspendedWebsites} suspended`}
          href="/super-admin/websites"
          icon="globe2"
          tone="success"
        />
        <Stat
          label="Custom Domains"
          value={totalDomains}
          hint={`${verifiedDomains} verified`}
          href="/super-admin/domains"
          icon="hdd-network"
          tone="info"
        />
        <Stat
          label="Themes"
          value={themes.length}
          hint={themes.join(", ") || "Built-in only"}
          href="/super-admin/themes"
          icon="palette2"
          tone="warning"
        />
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="card h-100">
            <div className="card-body d-flex align-items-center justify-content-between gap-2">
              <div className="min-w-0">
                <div className="small text-body-secondary text-uppercase fw-semibold">
                  Platform Email &amp; OTP SMTP
                </div>
                <div className="fw-semibold mt-1 text-truncate">
                  {platformSmtp.host && platformSmtp.fromAddress
                    ? `${platformSmtp.host}:${platformSmtp.port}`
                    : "Not configured yet"}
                </div>
              </div>
              <Link href="/super-admin/email" className="btn btn-outline-primary btn-sm text-nowrap">
                Configure
              </Link>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card h-100">
            <div className="card-body d-flex align-items-center justify-content-between gap-2">
              <div className="min-w-0">
                <div className="small text-body-secondary text-uppercase fw-semibold">
                  Payment Gateways
                </div>
                <div className="fw-semibold mt-1 text-capitalize text-truncate">
                  {platformGateways.length > 0
                    ? `${platformGateways.length} active (${platformGateways.map((g) => g.id).join(", ")})`
                    : "None enabled"}
                </div>
              </div>
              <Link href="/super-admin/payments" className="btn btn-outline-primary btn-sm text-nowrap">
                Configure
              </Link>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="card h-100">
            <div className="card-body d-flex align-items-center justify-content-between gap-2">
              <div className="min-w-0">
                <div className="small text-body-secondary text-uppercase fw-semibold">
                  Website Plans
                </div>
                <div className="fw-semibold mt-1 text-truncate">
                  {activePlans.length > 0
                    ? `${activePlans.length} active plan${activePlans.length === 1 ? "" : "s"}`
                    : "No plans yet"}
                </div>
              </div>
              <Link href="/super-admin/plans" className="btn btn-outline-primary btn-sm text-nowrap">
                Manage Plans
              </Link>
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header d-flex justify-content-between align-items-center">
          <span className="fw-semibold">Recent Websites</span>
          <Link href="/super-admin/websites" className="small">
            View all →
          </Link>
        </div>
        <div className="table-responsive">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                <th>Website</th>
                <th>Domain / Subdomain</th>
                <th>Primary Admin</th>
                <th>Type</th>
                <th>Theme</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {recentWebsites.map((site) => {
                const admin =
                  (site.admin_id ? adminById.get(String(site.admin_id)) : undefined) ??
                  primaryBySite.get(String(site._id));
                const adminName = admin
                  ? `${admin.first_name} ${admin.last_name}`.trim() || admin.email
                  : site.admin_email || "—";
                const primaryDomain = effectivePrimaryDomain(site.slug, site.primary_domain, reqHost);
                const url = websiteOrigin(primaryDomain, reqHost);
                return (
                  <tr key={String(site._id)}>
                    <td>
                      <Link href={`/super-admin/websites/${site._id}`} className="fw-semibold">
                        {site.name}
                      </Link>
                    </td>
                    <td>
                      <code>{primaryDomain}</code>
                    </td>
                    <td>
                      {admin ? (
                        <Link href={`/super-admin/admins/${admin._id}`}>
                          {adminName}
                        </Link>
                      ) : (
                        adminName
                      )}
                    </td>
                    <td className="text-capitalize">{site.type}</td>
                    <td>{site.theme || "Built-in"}</td>
                    <td>
                      <span
                        className={`badge bg-${
                          site.status === "active"
                            ? "success"
                            : site.status === "suspended"
                              ? "danger"
                              : "secondary"
                        }`}
                      >
                        {site.status}
                      </span>
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-2">
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline-secondary btn-sm"
                        >
                          Visit
                        </a>
                        {site.status !== "suspended" && admin?.status === "active" ? (
                          <form action={superOpenSiteAdminAction}>
                            <input type="hidden" name="id" value={String(site._id)} />
                            <button type="submit" className="btn btn-primary btn-sm">
                              Open Admin Panel
                            </button>
                          </form>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {recentWebsites.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-body-secondary">
                    No websites created yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
