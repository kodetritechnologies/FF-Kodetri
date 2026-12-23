import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { getFooterSections } from "@/lib/site-settings";
import { FooterSectionsForm } from "./footer-form";

export const metadata: Metadata = { title: "Footer Settings" };
export const dynamic = "force-dynamic";

export default async function FooterSettingPage() {
  const admin = await requirePermission("Setting", "view");
  const sections = await getFooterSections();
  return (
    <FooterSectionsForm
      initial={sections.map(({ title, content }) => ({ title, content }))}
      readOnly={!can(admin.access, "Setting", "update")}
    />
  );
}
