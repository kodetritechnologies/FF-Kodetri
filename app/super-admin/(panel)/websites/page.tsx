import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { PageHeader } from "@/components/admin/page-header";
import { connectDb } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { effectivePrimaryDomain, websiteOrigin } from "@/lib/platform/hosts";
import { Admin } from "@/models/Admin";
import { Website } from "@/models/Website";
import { superOpenSiteAdminAction, toggleWebsiteStatusAction } from "../actions";

export const metadata: Metadata = { title: "Websites" };
export const dynamic = "force-dynamic";

export default async function SuperAdminWebsitesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string }>;
}) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = (sp.status ?? "").trim();
  await connectDb();

  const filter: Record<string, unknown> = {};
  if (q) {
    const rx = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: rx, $options: "i" } },
      { slug: { $regex: rx, $options: "i" } },
      { primary_domain: { $regex: rx, $options: "i" } },
    ];
  }
  if (["active", "draft", "suspended"].includes(status)) {
    filter.status = status;
  }

  const [websites, admins] = await Promise.all([
    Website.find(filter).sort({ created_at: -1 }).lean(),
    Admin.find({ deleted_at: null })
      .select("_id website_id first_name last_name email status is_primary")
      .setOptions({ skipWebsiteScope: true })
      .lean(),
  ]);
  const adminById = new Map(admins.map((a) => [String(a._id), a]));
  const primaryBySite = new Map<string, (typeof admins)[number]>();
  for (const a of admins) {
    const key = String((a as unknown as { website_id?: unknown }).website_id ?? "");
    if (!key) continue;
    const cur = primaryBySite.get(key);
    if (!cur || a.is_primary) primaryBySite.set(key, a);
  }
  const reqHost = (await headers()).get("x-platform-host") || (await headers()).get("host");

  return (
    <>
      <PageHeader
        title="Websites"
        description="Every website and its Admin panel across the platform."
        action={
          <Link href="/super-admin/websites/new" className="btn btn-primary btn-sm">
            + Create Website
          </Link>
        }
      />

      <div className="card">
        <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
          <div className="d-flex gap-2 align-items-center">
            <span className="fw-semibold">All Websites ({websites.length})</span>
            <div className="btn-group btn-group-sm ms-2">
              <Link href="/super-admin/websites" className={`btn btn-outline-secondary ${!status ? "active" : ""}`}>
                All
              </Link>
              <Link href="/super-admin/websites?status=active" className={`btn btn-outline-secondary ${status === "active" ? "active" : ""}`}>
                Active
              </Link>
              <Link href="/super-admin/websites?status=draft" className={`btn btn-outline-secondary ${status === "draft" ? "active" : ""}`}>
                Draft
              </Link>
              <Link href="/super-admin/websites?status=suspended" className={`btn btn-outline-secondary ${status === "suspended" ? "active" : ""}`}>
                Suspended
              </Link>
            </div>
          </div>
          <form className="d-flex gap-2">
            {status ? <input type="hidden" name="status" value={status} /> : null}
            <input name="q" defaultValue={q} placeholder="Search name or domain" className="form-control form-control-sm" />
            <button type="submit" className="btn btn-outline-secondary btn-sm">
              Search
            </button>
          </form>
        </div>

        <div className="table-responsive">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                <th>Website</th>
                <th>Domain</th>
                <th>Primary Admin</th>
                <th>Type</th>
                <th>Theme</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {websites.map((site) => {
                const admin =
                  (site.admin_id ? adminById.get(String(site.admin_id)) : undefined) ??
                  primaryBySite.get(String(site._id));
                const adminLabel = admin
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
                          {adminLabel}
                        </Link>
                      ) : (
                        adminLabel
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
                              Open Admin
                            </button>
                          </form>
                        ) : null}
                        <form action={toggleWebsiteStatusAction}>
                          <input type="hidden" name="id" value={String(site._id)} />
                          <button
                            type="submit"
                            className={`btn btn-sm btn-outline-${site.status === "suspended" ? "success" : "danger"}`}
                          >
                            {site.status === "suspended" ? "Activate" : "Suspend"}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {websites.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-body-secondary">
                    No websites found.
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
