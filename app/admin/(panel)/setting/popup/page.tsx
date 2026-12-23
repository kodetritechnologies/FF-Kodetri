import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getPopup } from "@/lib/site-settings";
import { Page } from "@/models/Page";
import { PopupForm } from "./popup-form";

export const metadata: Metadata = { title: "Popup" };
export const dynamic = "force-dynamic";

export default async function PopupPage() {
  const admin = await requirePermission("Setting", "view");
  await connectDb();
  const [popup, pages] = await Promise.all([
    getPopup(),
    Page.find({ deleted_at: null }).sort({ name: 1 }).select("name slug is_homepage").lean(),
  ]);
  return (
    <PopupForm
      initial={popup}
      pages={pages.map((page) => ({
        slug: page.slug,
        name: page.is_homepage ? `${page.name} (homepage)` : page.name,
      }))}
      readOnly={!can(admin.access, "Setting", "update")}
    />
  );
}
