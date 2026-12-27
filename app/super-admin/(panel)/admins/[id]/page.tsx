import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { PageHeader } from "@/components/admin/page-header";
import { connectDb } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { effectivePrimaryDomain, websiteOrigin } from "@/lib/platform/hosts";
import { Admin } from "@/models/Admin";
import { Website } from "@/models/Website";
import {
  resetAdminPasswordAction,
  toggleAdminStatusAction,
  updateAdminAction,
} from "../../actions";
import { EditAdminForm, ResetPasswordForm } from "../../forms";
import { ImpersonateForm } from "../../impersonate-form";

export const metadata: Metadata = { title: "Admin Details" };
export const dynamic = "force-dynamic";

export default async function AdminDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const admin = await Admin.findById(id).setOptions({ skipWebsiteScope: true }).lean();
  if (!admin || (admin as unknown as { deleted_at?: Date | null }).deleted_at) notFound();

  const reqHost = (await headers()).get("x-platform-host") || (await headers()).get("host");
  const fullName = `${admin.first_name} ${admin.last_name}`.trim() || admin.email;
  const adminSiteId = String((admin as unknown as { website_id?: unknown }).website_id ?? "");

  const sameEmailAdmins = await Admin.find({ email: admin.email, deleted_at: null })
    .sort({ is_primary: -1, created_at: 1 })
    .select("_id website_id is_primary status")
    .setOptions({ skipWebsiteScope: true })
    .lean();

  const siteIds = Array.from(
    new Set(
      sameEmailAdmins
        .map((a) => String((a as unknown as { website_id?: unknown }).website_id ?? ""))
        .concat(adminSiteId)
        .filter((s) => /^[0-9a-f]{24}$/.test(s)),
    ),
  );
  const websites = await Website.find({ _id: { $in: siteIds } }).sort({ created_at: -1 }).lean();
  const siteById = new Map(websites.map((w) => [String(w._id), w]));
  const directSite = adminSiteId ? siteById.get(adminSiteId) : undefined;

  const canImpersonateDirect =
    admin.status === "active" && Boolean(directSite && directSite.status !== "suspended");

  const createSiteQuery = new URLSearchParams({
    email: admin.email,
    firstName: admin.first_name,
    lastName: admin.last_name ?? "",
    phone: admin.phone ?? "",
  }).toString();

  return (
    <>
      <PageHeader
        title={fullName}
        description={`${admin.email}${directSite ? ` · ${directSite.name} (${effectivePrimaryDomain(directSite.slug, directSite.primary_domain, reqHost)})` : ""}`}
        action={
          <div className="d-flex flex-wrap gap-2">
            {canImpersonateDirect && directSite ? (
              <ImpersonateForm
                websiteId={String(directSite._id)}
                adminId={String(admin._id)}
                label="Impersonate Admin"
              />
            ) : null}
            <Link href={`/super-admin/websites/new?${createSiteQuery}`} className="btn btn-primary btn-sm">
              + Create Website for Admin
            </Link>
            <form action={toggleAdminStatusAction}>
              <input type="hidden" name="id" value={String(admin._id)} />
              <button
                type="submit"
                className={`btn btn-sm btn-outline-${admin.status === "active" ? "danger" : "success"}`}
              >
                {admin.status === "active" ? "Deactivate Admin" : "Activate Admin"}
              </button>
            </form>
            <Link href="/super-admin/admins" className="btn btn-outline-secondary btn-sm">
              ← Back
            </Link>
          </div>
        }
      />

      <div className="row g-4 mb-4">
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header fw-semibold">Admin Profile</div>
            <div className="card-body">
              <EditAdminForm
                admin={{
                  id: String(admin._id),
                  firstName: admin.first_name,
                  lastName: admin.last_name ?? "",
                  phone: admin.phone ?? "",
                }}
                action={updateAdminAction}
              />
            </div>
          </div>
        </div>
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header fw-semibold">Reset Password</div>
            <div className="card-body">
              <ResetPasswordForm id={String(admin._id)} action={resetAdminPasswordAction} />
            </div>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header fw-semibold">
          Websites for {admin.email} ({sameEmailAdmins.length})
        </div>
        <div className="table-responsive">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                <th>Website</th>
                <th>Domain</th>
                <th>Role</th>
                <th>Website Status</th>
                <th>Admin Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {sameEmailAdmins.map((entry) => {
                const entryId = String(entry._id);
                const sid = String((entry as unknown as { website_id?: unknown }).website_id ?? "");
                const site = siteById.get(sid);
                const canImpersonate =
                  entry.status === "active" && Boolean(site && site.status !== "suspended");
                return (
                  <tr key={entryId}>
                    <td>
                      {site ? (
                        <Link href={`/super-admin/websites/${site._id}`} className="fw-semibold">
                          {site.name}
                        </Link>
                      ) : (
                        "—"
                      )}
                      {entryId === String(admin._id) ? (
                        <span className="badge bg-info text-dark ms-2">Current</span>
                      ) : null}
                    </td>
                    <td>
                      <code>{site ? effectivePrimaryDomain(site.slug, site.primary_domain, reqHost) : "—"}</code>
                    </td>
                    <td>{entry.is_primary ? "Primary Admin" : "Team Admin"}</td>
                    <td>
                      {site ? (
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
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>
                      <span className={`badge bg-${entry.status === "active" ? "success" : "danger"}`}>
                        {entry.status}
                      </span>
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-2">
                        {site ? (
                          <a
                            href={websiteOrigin(effectivePrimaryDomain(site.slug, site.primary_domain, reqHost), reqHost)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-outline-secondary btn-sm"
                          >
                            Visit
                          </a>
                        ) : null}
                        {canImpersonate && site ? (
                          <ImpersonateForm
                            websiteId={String(site._id)}
                            adminId={entryId}
                            label="Impersonate"
                          />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {sameEmailAdmins.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-3 text-body-secondary">
                    No websites linked to this email yet.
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
