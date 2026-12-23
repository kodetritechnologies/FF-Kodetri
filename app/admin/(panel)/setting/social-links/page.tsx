import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { getSiteUrl } from "@/lib/site";
import { getSocialLinks } from "@/lib/site-settings";
import { SocialLinksForm } from "./social-form";

export const metadata: Metadata = { title: "Social Links" };
export const dynamic = "force-dynamic";

export default async function SocialLinksPage() {
  const admin = await requirePermission("Setting", "view");
  const [initial, siteUrl] = await Promise.all([getSocialLinks(), getSiteUrl()]);
  return (
    <SocialLinksForm
      initial={initial}
      readOnly={!can(admin.access, "Setting", "update")}
      access={{
        canUpload: can(admin.access, "File", "create"),
        canDelete: can(admin.access, "File", "delete"),
        siteUrl,
      }}
    />
  );
}
