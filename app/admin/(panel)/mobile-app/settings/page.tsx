import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { getMobileSettings } from "@/lib/mobile-app/settings";
import { can } from "@/lib/permissions";
import { getSiteUrl } from "@/lib/site";
import { AppSettingsForms } from "./settings-forms";

export const metadata: Metadata = { title: "App Settings" };
export const dynamic = "force-dynamic";

export default async function MobileAppSettingsPage() {
  const admin = await requirePermission("MobileApp", "view");
  const [settings, base] = await Promise.all([getMobileSettings(), getSiteUrl()]);
  return (
    <AppSettingsForms
      readOnly={!can(admin.access, "MobileApp", "update")}
      fileAccess={{ canUpload: can(admin.access, "File", "create"), canDelete: can(admin.access, "File", "delete"), siteUrl: base }}
      initial={{
        colors: settings.colors,
        app_name: settings.app_name,
        package_name: settings.package_name,
        version_name: settings.version_name,
        next_version_code: settings.next_version_code,
        splash_background: settings.splash_background,
        icon: settings.icon ? { id: settings.icon.id, url: `/media/${settings.icon.path}` } : null,
        splash: settings.splash ? { id: settings.splash.id, url: `/media/${settings.splash.path}` } : null,
        firebase: { android: !!settings.firebase_android, ios: !!settings.firebase_ios },
        keystore: settings.keystore ? { alias: settings.keystore.alias, created_at: settings.keystore.created_at } : null,
        apiKey: !!settings.api_key_id,
      }}
    />
  );
}
