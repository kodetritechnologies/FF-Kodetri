import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { getCustomCss } from "@/lib/site-settings";
import { CustomCssForm } from "./css-form";

export const metadata: Metadata = { title: "Custom CSS" };
export const dynamic = "force-dynamic";

export default async function CustomCssPage() {
  const admin = await requirePermission("Setting", "view");
  return (
    <CustomCssForm
      initial={await getCustomCss()}
      readOnly={!can(admin.access, "Setting", "update")}
    />
  );
}
