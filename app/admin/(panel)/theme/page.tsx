import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { menuLocation } from "@/lib/cms/menu-locations";
import { getEnv } from "@/lib/config/env";
import { can } from "@/lib/permissions";
import { getThemeGlobals } from "@/lib/theme/globals";
import { listThemeCategories, themeMetaMap } from "@/lib/theme/categories";
import { themeSample } from "@/lib/theme/choice";
import {
  activeThemeId,
  chosenTheme,
  installedThemes,
  isStarterTheme,
  isUploadedSiteTheme,
  loadTheme,
  resolveActiveTheme,
} from "@/lib/theme/loader";
import { getWebsiteBaseUrl } from "@/lib/tenant/context";
import { cleanThemeProps } from "@/lib/theme/values";
import { ThemeGlobalsForm } from "./globals-form";
import { ThemeChooser, type ThemeCard } from "./theme-chooser";

export const metadata: Metadata = { title: "Theme Setting" };
export const dynamic = "force-dynamic";

export default async function ThemePage() {
  const admin = await requirePermission("Setting", "view");
  const readOnly = !can(admin.access, "Setting", "update");
  const theme = await resolveActiveTheme();
  const installed = installedThemes(admin.websiteId, admin.adminDirId);
  const [categories, metaMap] = await Promise.all([
    listThemeCategories({ activeOnly: true, type: "theme" }),
    themeMetaMap(),
  ]);
  const cards: ThemeCard[] = installed.map((id) => {
    const loaded = loadTheme(id, admin.websiteId, admin.adminDirId);
    const sample = themeSample(id, admin.websiteId, admin.adminDirId);
    const uploaded = isUploadedSiteTheme(id, admin.websiteId, admin.adminDirId);
    const meta = metaMap.get(id);
    return {
      id,
      name: loaded?.info.name ?? id,
      version: loaded?.info.version ?? "",
      author: loaded?.info.author ?? "",
      sections: loaded?.sections.size ?? 0,
      uploaded,
      starter: isStarterTheme(id),
      approvalStatus: meta?.approvalStatus ?? "approved",
      categories: (meta?.categories ?? []).map((c) => c.name),
      locationLabel: uploaded
        ? `uploads/theme/${admin.adminDirId}/${admin.websiteId}/${id}`
        : `themes/${id}`,
      sample: sample
        ? {
            pages: (sample.pages ?? []).map((page) => page.name),
            menus: (sample.menus ?? []).map((menu) => menuLocation(menu.location)?.name ?? menu.location),
          }
        : null,
    };
  });
  const chooser = (
    <ThemeChooser
      themes={cards}
      categories={categories.map((cat) => ({ id: cat.id, name: cat.name }))}
      active={theme?.info.id ?? null}
      readOnly={readOnly}
      canImport={!readOnly && can(admin.access, "Page", "create") && can(admin.access, "Navigation", "create")}
      uploadFolderHint={`uploads/theme/${admin.adminDirId}/${admin.websiteId}`}
    />
  );

  if (!theme) {
    const wanted = (() => {
      try {
        return getEnv().THEME;
      } catch {
        return "";
      }
    })();
    return (
      <>
        <PageHeader title="Theme Setting" />
        {chooser}
        <div className="card u-narrow">
          <div className="card-body">
            <h2 className="h5">No theme is active</h2>
            {wanted && chosenTheme(admin.websiteId) === null && !activeThemeId(admin.websiteId) ? (
              <p className="text-danger">
                THEME=&quot;{wanted}&quot; is set in .env.local, but there is no folder themes/
                {wanted} with a theme.json in it.
              </p>
            ) : null}
            <p className="mb-0">
              The website uses the built-in design.{" "}
              {installed.length > 0
                ? "Choose a theme above and press Activate; its header, footer and sections are used at once."
                : "To use a theme, place its folder in the project's themes/ folder (see themes/README.md for how to make one from an HTML template), then activate it here."}
            </p>
          </div>
        </div>
      </>
    );
  }

  const values = cleanThemeProps(theme.globalFields, await getThemeGlobals(theme.info.id));
  const base = await getWebsiteBaseUrl();

  return (
    <>
      <PageHeader
        title="Theme Setting"
        description={`Text, links and images shared by every page of the theme “${theme.info.name}”.`}
      />
      {chooser}
      <div className="row g-4">
        <div className="col-lg-8">
          {theme.globalFields.length > 0 ? (
            <ThemeGlobalsForm
              fields={theme.globalFields}
              initial={values}
              readOnly={readOnly}
              access={{
                canUpload: can(admin.access, "File", "create"),
                canDelete: can(admin.access, "File", "delete"),
                siteUrl: base,
              }}
            />
          ) : (
            <div className="card">
              <div className="card-body text-body-secondary">
                This theme&apos;s header and footer have nothing marked for editing. Menus come from
                CMS → Navigation.
              </div>
            </div>
          )}
        </div>
        <div className="col-lg-4">
          <div className="card">
            <div className="card-header card-header-dark fw-semibold">Active theme</div>
            <ul className="list-group list-group-flush small">
              <li className="list-group-item d-flex justify-content-between">
                <span className="text-body-secondary">Name</span>
                <span className="fw-semibold">{theme.info.name}</span>
              </li>
              <li className="list-group-item d-flex justify-content-between">
                <span className="text-body-secondary">Folder</span>
                <code>themes/{theme.info.id}</code>
              </li>
              <li className="list-group-item d-flex justify-content-between">
                <span className="text-body-secondary">Version</span>
                <span>{theme.info.version}</span>
              </li>
              {theme.info.author ? (
                <li className="list-group-item d-flex justify-content-between">
                  <span className="text-body-secondary">Author</span>
                  <span>{theme.info.author}</span>
                </li>
              ) : null}
              <li className="list-group-item d-flex justify-content-between">
                <span className="text-body-secondary">Sections</span>
                <span>{theme.sections.size}</span>
              </li>
              <li className="list-group-item d-flex justify-content-between">
                <span className="text-body-secondary">Partials</span>
                <span>{theme.partials.size}</span>
              </li>
            </ul>
          </div>
          {theme.warnings.length > 0 ? (
            <div className="alert alert-warning small mt-3 mb-0">
              <div className="fw-semibold mb-1">Problems in the theme files</div>
              <ul className="mb-0 ps-3">
                {theme.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
