import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { PageHeader } from "@/components/admin/page-header";
import { connectDb } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { effectivePrimaryDomain } from "@/lib/platform/hosts";
import { Admin } from "@/models/Admin";
import { Website } from "@/models/Website";
import { toggleAdminStatusAction } from "../actions";
import { ImpersonateForm } from "../impersonate-form";

export const metadata: Metadata = { title: "Admins" };
export const dynamic = "force-dynamic";

export default async function SuperAdminAdminsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireSuperAdmin();
  const q = ((await searchParams).q ?? "").trim();
  await connectDb();

  const filter: Record<string, unknown> = { deleted_at: null };
  if (q) {
    const rx = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { first_name: { $regex: rx, $options: "i" } },
      { last_name: { $regex: rx, $options: "i" } },
      { email: { $regex: rx, $options: "i" } },
    ];
  }

  const reqHost = (await headers()).get("x-platform-host") || (await headers()).get("host");
  const [admins, allWebsites] = await Promise.all([
    Admin.find(filter)
      .sort({ is_primary: -1, created_at: -1 })
      .select("_id website_id first_name last_name email is_primary status created_at")
      .setOptions({ skipWebsiteScope: true })
      .lean(),
    Website.find({})
      .select("_id slug name primary_domain status")
      .lean(),
  ]);

  const siteMap = new Map(allWebsites.map((w) => [String(w._id), w]));

  return (
    <>
      <PageHeader
        title="Website Admins"
        description="Manage Website Admin accounts and sign in directly to any Admin panel."
        action={
          <Link href="/super-admin/admins/new" className="btn btn-primary btn-sm">
            + Create Admin
          </Link>
        }
      />

      <div className="card">
        <div className="card-header d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span className="fw-semibold">All Admins ({admins.length})</span>
          <form className="d-flex gap-2">
            <input
              name="q"
              defaultValue={q}
              placeholder="Search name or email"
              className="form-control form-control-sm"
            />
            <button type="submit" className="btn btn-outline-secondary btn-sm">
              Search
            </button>
          </form>
        </div>

        <div className="table-responsive">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                <th>Admin</th>
                <th>Email</th>
                <th>Website</th>
                <th>Role</th>
                <th>Status</th>
                <th>Created</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((admin) => {
                const adminId = String(admin._id);
                const fullName = `${admin.first_name} ${admin.last_name}`.trim() || admin.email;
                const rawSite = (admin as unknown as { website_id?: unknown }).website_id;
                const site = rawSite ? siteMap.get(String(rawSite)) : undefined;
                const canImpersonate =
                  admin.status === "active" && Boolean(site && site.status !== "suspended");

                return (
                  <tr key={adminId}>
                    <td>
                      <Link href={`/super-admin/admins/${adminId}`} className="fw-semibold">
                        {fullName}
                      </Link>
                    </td>
                    <td>{admin.email}</td>
                    <td>
                      {site ? (
                        <>
                          <Link href={`/super-admin/websites/${site._id}`} className="fw-semibold">
                            {site.name}
                          </Link>
                          <div className="small text-body-secondary">
                            <code>{effectivePrimaryDomain(site.slug, site.primary_domain, reqHost)}</code>
                          </div>
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <span className={`badge bg-${admin.is_primary ? "primary" : "secondary"}`}>
                        {admin.is_primary ? "Primary Admin" : "Team Admin"}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`badge bg-${
                          admin.status === "active"
                            ? "success"
                            : admin.status === "invited"
                              ? "warning text-dark"
                              : "danger"
                        }`}
                      >
                        {admin.status}
                      </span>
                    </td>
                    <td className="text-body-secondary small">
                      {new Date(admin.created_at).toLocaleDateString("en-GB")}
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex flex-wrap justify-content-end align-items-center gap-2">
                        {canImpersonate && site ? (
                          <ImpersonateForm
                            websiteId={String(site._id)}
                            adminId={adminId}
                            label="Impersonate"
                          />
                        ) : null}
                        <Link href={`/super-admin/admins/${adminId}`} className="btn btn-outline-primary btn-sm">
                          Manage
                        </Link>
                        <form action={toggleAdminStatusAction}>
                          <input type="hidden" name="id" value={adminId} />
                          <button
                            type="submit"
                            className={`btn btn-sm btn-outline-${admin.status === "active" ? "danger" : "success"}`}
                          >
                            {admin.status === "active" ? "Deactivate" : "Activate"}
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {admins.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-4 text-body-secondary">
                    No admins found.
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
