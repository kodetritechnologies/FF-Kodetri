import "../admin-styles";
import { AdminThemeRoot } from "@/components/admin/theme-root";
import { buildAdminThemeCss, isDefaultAdminTheme } from "@/lib/admin/palette";
import { getAdminThemeSettings } from "@/lib/admin/theme";

export default async function AdminRootLayout({ children }: { children: React.ReactNode }) {
  const theme = await getAdminThemeSettings();
  const themeCss = isDefaultAdminTheme(theme) ? undefined : buildAdminThemeCss(theme);
  return <AdminThemeRoot themeCss={themeCss}>{children}</AdminThemeRoot>;
}
