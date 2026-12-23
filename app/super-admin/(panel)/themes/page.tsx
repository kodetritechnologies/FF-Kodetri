import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import {
  ThemeMiniPreview,
  ThemePreviewTriggerButton,
} from "@/components/theme/theme-preview-modal";
import { connectDb } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { listThemeCategories, themeMetaMap } from "@/lib/theme/categories";
import { catalogThemes, loadTheme } from "@/lib/theme/loader";
import { Website } from "@/models/Website";
import { superSetThemeApprovalAction } from "../actions";
import { ThemeCategoryAssignForm } from "./theme-category-assign";
import { ThemeDeleteButton, ThemeUploadCard } from "./theme-upload-card";

export const metadata: Metadata = { title: "Themes" };
export const dynamic = "force-dynamic";

const STATUS_ORDER = { pending: 0, approved: 1, rejected: 2 } as const;

export default async function SuperAdminThemesPage() {
  await requireSuperAdmin();
  await connectDb();
  const [catalog, sites, allCategories, metaMap] = await Promise.all([
    Promise.resolve(catalogThemes()),
    Website.find({}).select("_id admin_id name theme").lean(),
    listThemeCategories({ type: "theme" }),
    themeMetaMap(),
  ]);

  const themeCards = catalog
    .map((entry) => {
      const loaded = loadTheme(entry.id, entry.siteId, entry.adminId);
      const activeWebsites = sites.filter((site) => site.theme === entry.id);
      const meta = metaMap.get(entry.id);
      const approvalStatus = meta?.approvalStatus ?? "approved";
      return {
        id: entry.id,
        name: loaded?.info.name ?? entry.id,
        version: loaded?.info.version || "1.0.0",
        sections: loaded?.sections.size ?? 0,
        partials: loaded?.partials.size ?? 0,
        activeWebsites,
        approvalStatus,
        uploadedByEmail: meta?.uploadedByEmail ?? "",
        selectedCategoryIds: (meta?.categories ?? []).map((c) => c.id),
      };
    })
    .sort((a, b) => STATUS_ORDER[a.approvalStatus] - STATUS_ORDER[b.approvalStatus]);

  const pendingCount = themeCards.filter((t) => t.approvalStatus === "pending").length;

  return (
    <>
      <PageHeader
        title="Themes"
        description="Upload themes, approve admin-submitted themes, select their categories, and preview how they look during registration."
        action={
          <Link href="/super-admin/categories?type=theme" className="btn btn-outline-primary btn-sm">
            Manage Categories ({allCategories.length})
          </Link>
        }
      />

      <ThemeUploadCard
        categories={allCategories.map((c) => ({ id: c.id, name: c.name }))}
      />

      <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
        <h2 className="h5 mb-0">All Themes ({themeCards.length})</h2>
        {pendingCount > 0 ? (
          <span className="badge bg-warning text-dark">
            {pendingCount} Pending Approval
          </span>
        ) : null}
      </div>

      <div className="row g-3">
        {themeCards.map((theme) => (
          <div key={theme.id} className="col-md-6 col-xl-4">
            <div className={`card h-100 overflow-hidden ${theme.approvalStatus === "pending" ? "border-warning" : ""}`}>
              <ThemeMiniPreview themeId={theme.id} themeName={theme.name} />
              <div className="card-header d-flex justify-content-between align-items-center gap-2">
                <span className="fw-semibold text-truncate">{theme.name}</span>
                <div className="d-flex align-items-center gap-1 flex-shrink-0">
                  {theme.approvalStatus === "pending" ? (
                    <span className="badge bg-warning text-dark">Pending</span>
                  ) : theme.approvalStatus === "rejected" ? (
                    <span className="badge bg-danger">Rejected</span>
                  ) : (
                    <span className="badge bg-success-subtle text-success border border-success-subtle">Approved</span>
                  )}
                  <span className="badge bg-light text-dark border">v{theme.version}</span>
                </div>
              </div>
              <div className="card-body d-flex flex-column">
                <div className="small text-body-secondary mb-1">
                  {theme.sections} sections · {theme.partials} partials
                </div>
                {theme.uploadedByEmail ? (
                  <div className="small text-body-secondary mb-2">
                    Uploaded by: <span className="fw-medium">{theme.uploadedByEmail}</span>
                  </div>
                ) : null}
                <div className="small fw-semibold mb-1">
                  Active on {theme.activeWebsites.length} website{theme.activeWebsites.length === 1 ? "" : "s"}:
                </div>
                {theme.activeWebsites.length > 0 ? (
                  <ul className="small mb-2 ps-3">
                    {theme.activeWebsites.map((u) => (
                      <li key={String(u._id)}>
                        <Link href={`/super-admin/websites/${u._id}`}>{u.name}</Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="small text-body-secondary mb-2">Not assigned to any website yet.</div>
                )}

                <ThemeCategoryAssignForm
                  themeId={theme.id}
                  allCategories={allCategories.map((c) => ({ id: c.id, name: c.name, isActive: c.isActive }))}
                  selectedIds={theme.selectedCategoryIds}
                />

                <div className="mt-auto pt-3 border-top d-flex flex-wrap justify-content-between align-items-center gap-2">
                  <div className="d-flex flex-wrap gap-1">
                    <ThemePreviewTriggerButton themeId={theme.id} themeName={theme.name} />
                    {theme.approvalStatus !== "approved" ? (
                      <form action={superSetThemeApprovalAction}>
                        <input type="hidden" name="themeId" value={theme.id} />
                        <input type="hidden" name="status" value="approved" />
                        <button type="submit" className="btn btn-success btn-sm">
                          Approve
                        </button>
                      </form>
                    ) : null}
                    {theme.approvalStatus === "pending" ? (
                      <form action={superSetThemeApprovalAction}>
                        <input type="hidden" name="themeId" value={theme.id} />
                        <input type="hidden" name="status" value="rejected" />
                        <button type="submit" className="btn btn-outline-warning btn-sm">
                          Reject
                        </button>
                      </form>
                    ) : null}
                  </div>
                  <ThemeDeleteButton themeId={theme.id} activeCount={theme.activeWebsites.length} />
                </div>
              </div>
            </div>
          </div>
        ))}
        {themeCards.length === 0 ? (
          <div className="col-12">
            <div className="alert alert-info">No themes uploaded yet. Drop a theme ZIP above to get started.</div>
          </div>
        ) : null}
      </div>
    </>
  );
}
