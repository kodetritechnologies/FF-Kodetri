import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getSeoSettings } from "@/lib/settings";
import { getSite, getSiteUrl } from "@/lib/site";
import { getWebsiteSettings } from "@/lib/website-settings";
import { Region } from "@/models/Region";
import { WebsiteSettingsForms } from "./website-forms";

export const metadata: Metadata = { title: "Website Settings" };
export const dynamic = "force-dynamic";

export default async function WebsiteSettingsPage() {
  const admin = await requirePermission("Setting", "view");
  await connectDb();
  const [site, settings, seo, countries, base] = await Promise.all([
    getSite(),
    getWebsiteSettings(),
    getSeoSettings(),
    Region.find({ type: "country", is_active: true }).sort({ name: 1 }).select("name").lean(),
    getSiteUrl(),
  ]);
  const isStore = site?.type === "ecommerce";
  // States of the countries, for the tax rules (loaded only for online stores).
  const states = isStore
    ? await Region.find({
        parent: { $in: countries.map((country) => country._id) },
        is_active: true,
      })
        .sort({ name: 1 })
        .select("name parent")
        .lean()
    : [];

  return (
    <WebsiteSettingsForms
      isStore={isStore}
      siteUrl={base}
      settings={settings}
      searchConsole={seo.googleVerification}
      countries={countries.map((country) => ({ id: String(country._id), name: country.name }))}
      states={states.map((state) => ({
        id: String(state._id),
        name: state.name,
        parent: String(state.parent),
      }))}
      readOnly={!can(admin.access, "Setting", "update")}
      fileAccess={{
        canUpload: can(admin.access, "File", "create"),
        canDelete: can(admin.access, "File", "delete"),
        siteUrl: base,
      }}
    />
  );
}
