import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { ensureRedirectFile, getRedirectRules } from "@/lib/redirects";
import { RedirectsForm } from "./redirects-form";

export const metadata: Metadata = { title: "URL Redirects" };
export const dynamic = "force-dynamic";

export default async function RedirectUrlsPage() {
  const admin = await requirePermission("Setting", "view");
  await ensureRedirectFile();
  return (
    <RedirectsForm
      initial={await getRedirectRules()}
      readOnly={!can(admin.access, "Setting", "update")}
    />
  );
}
