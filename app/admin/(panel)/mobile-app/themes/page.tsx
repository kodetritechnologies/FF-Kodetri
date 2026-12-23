import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { getMobileSettings } from "@/lib/mobile-app/settings";
import { MOBILE_THEMES } from "@/lib/mobile-app/themes";
import { can } from "@/lib/permissions";
import { ThemesScreen } from "./themes-screen";

export const metadata: Metadata = { title: "App Themes" };
export const dynamic = "force-dynamic";

export default async function MobileThemesPage() {
  const admin = await requirePermission("MobileApp", "view");
  const settings = await getMobileSettings();
  return <ThemesScreen themes={MOBILE_THEMES} active={settings.active_theme} canActivate={can(admin.access, "MobileApp", "update")} />;
}
