import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { PageHeader } from "@/components/admin/page-header";
import { connectDb } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { effectivePrimaryDomain, platformDomainFor, websiteOrigin } from "@/lib/platform/hosts";
import { Admin } from "@/models/Admin";
import { Blog } from "@/models/Blog";
import { Domain } from "@/models/Domain";
import { Order } from "@/models/Order";
import { Page } from "@/models/Page";
import { Product } from "@/models/Product";
import { Website } from "@/models/Website";
import {
  superAddDomainAction,
  superDeleteWebsiteAction,
  superOpenSiteAdminAction,
  superRemoveDomainAction,
  superSetPrimaryDomainAction,
  superUpdateWebsiteAction,
  superVerifyDomainAction,
  toggleWebsiteStatusAction,
} from "../../actions";
import { AddDomainForm, SuperEditWebsiteForm } from "../../forms";
import { ImpersonateForm } from "../../impersonate-form";

export const metadata: Metadata = { title: "Website Details" };
export const dynamic = "force-dynamic";

export default async function SuperAdminWebsiteDetailPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSuperAdmin();
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const site = await Website.findById(id).lean();
  if (!site) notFound();

  const reqHost = (await headers()).get("x-platform-host") || (await headers()).get("host");
  const [domains, admins, pagesCount, blogsCount, productsCount, ordersCount] = await Promise.all([
    Domain.find({ website_id: site._id }).sort({ created_at: -1 }).lean(),
    Admin.find({ website_id: site._id }).setOptions({ skipWebsiteScope: true, withTrashed: true }).lean(),
    Page.countDocuments({ website_id: site._id, deleted_at: null }).setOptions({ skipWebsiteScope: true }),
    Blog.countDocuments({ website_id: site._id, deleted_at: null }).setOptions({ skipWebsiteScope: true }),
    Product.countDocuments({ website_id: site._id, deleted_at: null }).setOptions({ skipWebsiteScope: true }),
    Order.countDocuments({ website_id: site._id, deleted_at: null }).setOptions({ skipWebsiteScope: true }),
  ]);

  const activeAdmins = admins.filter(
    (a) => !(a as unknown as { deleted_at?: Date | null }).deleted_at && a.status === "active",
  );
  const primaryAdmin =
    (site.admin_id ? admins.find((a) => String(a._id) === String(site.admin_id)) : undefined) ??
    admins.find((a) => a.is_primary) ??
    activeAdmins[0];
  const primaryAdminName = primaryAdmin
    ? `${primaryAdmin.first_name} ${primaryAdmin.last_name}`.trim() || primaryAdmin.email
    : site.admin_email || "No admin";
  const hasActiveAdmin = activeAdmins.length > 0;

  const primaryDomain = effectivePrimaryDomain(site.slug, site.primary_domain, reqHost);
  const url = websiteOrigin(primaryDomain, reqHost);
  const platformSubdomain = platformDomainFor(site.slug, reqHost);

  return (
    <>
      <PageHeader
        title={site.name}
        description={`${primaryDomain} · Primary Admin: ${primaryAdminName}`}
        action={
          <div className="d-flex flex-wrap gap-2">
            <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-outline-secondary btn-sm">
              Visit Website ↗
            </a>
            {site.status !== "suspended" && hasActiveAdmin ? (
              <form action={superOpenSiteAdminAction}>
                <input type="hidden" name="id" value={String(site._id)} />
                <button type="submit" className="btn btn-primary btn-sm">
                  Open CoreUI Admin Panel ↗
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
            <Link href="/super-admin/websites" className="btn btn-outline-secondary btn-sm">
              ← Back
            </Link>
          </div>
        }
      />

      <div className="row g-3 mb-4">
        <div className="col-sm-6 col-xl-3">
          <div className="card"><div className="card-body"><div className="fs-4 fw-semibold">{pagesCount}</div><div className="small text-body-secondary">Pages</div></div></div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="card"><div className="card-body"><div className="fs-4 fw-semibold">{blogsCount}</div><div className="small text-body-secondary">Blogs</div></div></div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="card"><div className="card-body"><div className="fs-4 fw-semibold">{productsCount}</div><div className="small text-body-secondary">Products</div></div></div>
        </div>
        <div className="col-sm-6 col-xl-3">
          <div className="card"><div className="card-body"><div className="fs-4 fw-semibold">{ordersCount}</div><div className="small text-body-secondary">Orders</div></div></div>
        </div>
      </div>

      <div className="row g-4 mb-4">
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header fw-semibold">Website Settings</div>
            <div className="card-body">
              <SuperEditWebsiteForm
                website={{
                  id: String(site._id),
                  name: site.name,
                  adminId: primaryAdmin ? String(primaryAdmin._id) : String(site.admin_id ?? ""),
                  status: site.status,
                }}
                admins={activeAdmins.map((a) => ({
                  id: String(a._id),
                  name: `${a.first_name} ${a.last_name}`.trim() || a.email,
                  email: a.email,
                }))}
                action={superUpdateWebsiteAction}
              />
            </div>
          </div>
        </div>

        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header fw-semibold">Add Custom Domain</div>
            <div className="card-body">
              <p className="small text-body-secondary">
                Default subdomain: <code>{platformSubdomain}</code>
                {primaryDomain !== platformSubdomain ? (
                  <>
                    {" "}
                    <form action={superSetPrimaryDomainAction} className="d-inline">
                      <input type="hidden" name="websiteId" value={String(site._id)} />
                      <input type="hidden" name="domain" value={platformSubdomain} />
                      <button type="submit" className="btn btn-link btn-sm p-0">
                        Use subdomain as primary
                      </button>
                    </form>
                  </>
                ) : null}
              </p>
              <AddDomainForm websiteId={String(site._id)} action={superAddDomainAction} />
            </div>
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header fw-semibold">Custom Domains ({domains.length})</div>
        <div className="table-responsive">
          <table className="table table-hover mb-0">
            <thead>
              <tr>
                <th>Domain</th>
                <th>TXT Verification Record</th>
                <th>Verification</th>
                <th>SSL</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {domains.map((dom) => (
                <tr key={String(dom._id)}>
                  <td>
                    <code>{dom.domain}</code>
                    {primaryDomain === dom.domain ? (
                      <span className="badge bg-primary ms-2">Primary</span>
                    ) : null}
                  </td>
                  <td className="small">
                    <code>_kodetri-verify.{dom.domain}</code> → <code>{dom.verification_token}</code>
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
                      ) : primaryDomain !== dom.domain ? (
                        <form action={superSetPrimaryDomainAction}>
                          <input type="hidden" name="websiteId" value={String(site._id)} />
                          <input type="hidden" name="domain" value={dom.domain} />
                          <button type="submit" className="btn btn-outline-primary btn-sm">
                            Set Primary
                          </button>
                        </form>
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
              ))}
              {domains.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-3 text-body-secondary">
                    No custom domains added yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-header fw-semibold">Website Admins ({admins.length})</div>
        <div className="table-responsive">
          <table className="table table-sm mb-0">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Primary</th>
                <th>Status</th>
                <th className="text-end">Actions</th>
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => {
                const deletedAt = (a as unknown as { deleted_at?: Date | null }).deleted_at;
                const canImpersonate =
                  !deletedAt &&
                  a.status === "active" &&
                  site.status !== "suspended";
                return (
                  <tr key={String(a._id)}>
                    <td>
                      <Link href={`/super-admin/admins/${a._id}`} className="fw-semibold">
                        {`${a.first_name} ${a.last_name}`.trim() || a.email}
                      </Link>
                    </td>
                    <td>{a.email}</td>
                    <td>{a.is_primary ? "Yes" : "No"}</td>
                    <td>{deletedAt ? "trashed" : a.status}</td>
                    <td className="text-end">
                      {canImpersonate ? (
                        <ImpersonateForm
                          websiteId={String(site._id)}
                          adminId={String(a._id)}
                          label="Impersonate"
                          className="btn btn-outline-primary btn-sm text-nowrap"
                        />
                      ) : null}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card border-danger">
        <div className="card-header bg-danger text-white fw-semibold">Danger Zone</div>
        <div className="card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div>
            <div className="fw-semibold">Delete Website</div>
            <div className="small text-body-secondary">
              Permanently deletes this website, its database records, custom domains, and uploaded files.
            </div>
          </div>
          <form action={superDeleteWebsiteAction}>
            <input type="hidden" name="id" value={String(site._id)} />
            <button type="submit" className="btn btn-danger btn-sm">
              Delete Website Permanently
            </button>
          </form>
        </div>
      </div>
    </>
  );
}
