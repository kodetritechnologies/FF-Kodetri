import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/shell";
import { Icon } from "@/components/ui/icon";
import { allNavLinks, allSettingsLinks, type ModuleNavItem } from "@/lib/admin/nav";
import { buildAdminThemeCss, isDefaultAdminTheme, resolveAdminLogo } from "@/lib/admin/palette";
import { getAdminThemeSettings } from "@/lib/admin/theme";
import { bellFor } from "@/lib/notifications/inbox";
import { logoutAction } from "@/lib/auth/actions";
import { requireAdmin } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { getSite, getSiteUrl } from "@/lib/site";
import { getWebsiteSettings } from "@/lib/website-settings";
import { MODULE_CATEGORIES } from "@/lib/modules/fields";
import { listModules } from "@/lib/modules/load";

export const metadata: Metadata = {
  title: { default: "Admin", template: "%s · Admin" },
  robots: { index: false, follow: false },
};

/** The time of this request, read outside the component so rendering stays pure. */
const requestTime = () => Date.now();

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const admin = await requireAdmin();
  const site = await getSite();
  const isStore = site?.type === "ecommerce";

  const allowed = [...allNavLinks(), ...allSettingsLinks()]
    .filter((link) => (!link.module || can(admin.access, link.module, "view")) && (!link.storeOnly || isStore))
    .map((link) => link.href);

  // Module Builder modules, each in the sidebar section named by its category.
  const moduleNav: ModuleNavItem[] = (await listModules())
    .filter((item) => can(admin.access, item.permission, "view"))
    .map((item) => {
      const section = MODULE_CATEGORIES.find((category) => category.value === item.category)?.label ?? "CMS";
      const icon = `bi:${item.icon || "grid"}`;
      if (item.type === "single_page") return { section, item: { href: item.basePath, label: item.name, icon } };
      return {
        section,
        item: {
          label: item.name,
          icon,
          children: [
            { href: item.basePath, label: `All ${item.name}` },
            ...(can(admin.access, item.permission, "create") ? [{ href: `${item.basePath}/create`, label: `Create ${item.name}` }] : []),
            ...(item.softDelete ? [{ href: `${item.basePath}/trash`, label: `Trash ${item.name}` }] : []),
          ],
        },
      };
    });
  for (const entry of moduleNav)
    for (const link of entry.item.children ?? [{ href: entry.item.href! }]) allowed.push(link.href);

  const [bell, siteUrl, websiteSettings, adminTheme] = await Promise.all([
    bellFor(admin),
    getSiteUrl(),
    getWebsiteSettings(),
    getAdminThemeSettings(),
  ]);
  const siteLogo = resolveAdminLogo(websiteSettings.store_logo, adminTheme.sidebar, adminTheme.design);
  const themeCss = isDefaultAdminTheme(adminTheme) ? undefined : buildAdminThemeCss(adminTheme);
  const now = requestTime();

  return (
    <>
      {themeCss ? <style id="admin-palette-vars">{themeCss}</style> : null}
      <AdminShell
        siteName={site?.name ?? "Standalone"}
        siteLogo={siteLogo}
        siteUrl={siteUrl}
        adminName={admin.name}
        adminEmail={admin.email}
        adminAvatar={admin.avatar}
        roleName={admin.roleName}
        uiDesign={adminTheme.design}
        impersonated={admin.isImpersonated}
        impersonatedBy={admin.impersonatedBy}
        allowed={allowed}
        moduleNav={moduleNav}
        bell={bell}
        now={now}
        signOut={
          <form action={logoutAction}>
            <button type="submit" className="dropdown-item">
              <Icon name="box-arrow-right" className="me-2" /> Sign out
            </button>
          </form>
        }
      >
        {children}
      </AdminShell>
    </>
  );
}
