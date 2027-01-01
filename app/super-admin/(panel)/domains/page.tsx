import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { connectDb } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { getDomainProvisioningView } from "@/lib/platform/vercel-domains";
import { Admin } from "@/models/Admin";
import { Domain } from "@/models/Domain";
import { Website } from "@/models/Website";
import { superRemoveDomainAction, superVerifyDomainAction } from "../actions";
import { DomainProvisioningForm } from "./provisioning-form";

export const metadata: Metadata = { title: "Domains" };
export const dynamic = "force-dynamic";

export default async function SuperAdminDomainsPage() {
  await requireSuperAdmin();
  await connectDb();
  const [domains, websites, admins, provisioningView] = await Promise.all([
    Domain.find({}).sort({ created_at: -1 }).lean(),
    Website.find({}).select("_id name primary_domain admin_id admin_email").lean(),
    Admin.find({ deleted_at: null })
      .select("_id website_id first_name last_name email is_primary")
      .setOptions({ skipWebsiteScope: true })
      .lean(),
    getDomainProvisioningView(),
  ]);

  const siteMap = new Map(websites.map((w) => [String(w._id), w]));
  const adminById = new Map(admins.map((a) => [String(a._id), a]));

  return (
    <>
      <PageHeader title="Custom Domains" description="Custom domain mappings across all websites." />

      <DomainProvisioningForm view={provisioningView} />

      <div className="card">
        <div className="table-responsive">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                <th>Domain</th>
                <th>Website</th>
                <th>Primary Admin</th>
                <th>Verification</th>
                <th>SSL</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {domains.map((dom) => {
                const site = siteMap.get(String(dom.website_id));
                const admin = site?.admin_id ? adminById.get(String(site.admin_id)) : undefined;
                const adminLabel = admin
                  ? `${admin.first_name} ${admin.last_name}`.trim() || admin.email
                  : site?.admin_email || "—";
                return (
                  <tr key={String(dom._id)}>
                    <td>
                      <code>{dom.domain}</code>
                      {site?.primary_domain === dom.domain ? (
                        <span className="badge bg-primary ms-2">Primary</span>
                      ) : null}
                    </td>
                    <td>
                      {site ? <Link href={`/super-admin/websites/${site._id}`}>{site.name}</Link> : "—"}
                    </td>
                    <td>
                      {admin ? (
                        <Link href={`/super-admin/admins/${admin._id}`}>{adminLabel}</Link>
                      ) : (
                        adminLabel
                      )}
                    </td>
                    <td>
                      <span
                        className={`badge bg-${
                          dom.verification_status === "verified"
                            ? "success"
                            : dom.verification_status === "failed"
                              ? "danger"
                              : "warning"
                        }`}
                      >
                        {dom.verification_status}
                      </span>
                    </td>
                    <td>
                      <span className={`badge bg-${dom.ssl_status === "active" ? "success" : "secondary"}`}>
                        {dom.ssl_status}
                      </span>
                    </td>
                    <td className="text-end">
                      <div className="d-inline-flex gap-2">
                        {dom.verification_status !== "verified" ? (
                          <>
                            <form action={superVerifyDomainAction}>
                              <input type="hidden" name="id" value={String(dom._id)} />
                              <button type="submit" className="btn btn-outline-primary btn-sm">
                                Verify DNS
                              </button>
                            </form>
                            <form action={superVerifyDomainAction}>
                              <input type="hidden" name="id" value={String(dom._id)} />
                              <input type="hidden" name="approve" value="1" />
                              <button type="submit" className="btn btn-outline-success btn-sm">
                                Approve
                              </button>
                            </form>
                          </>
                        ) : null}
                        <form action={superRemoveDomainAction}>
                          <input type="hidden" name="id" value={String(dom._id)} />
                          <button type="submit" className="btn btn-outline-danger btn-sm">
                            Remove
                          </button>
                        </form>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {domains.length === 0 ? (
                <tr>
                  <td colSpan={6} className="text-center py-4 text-body-secondary">
                    No custom domains registered yet.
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
