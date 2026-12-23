import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { imageCacheSize } from "@/lib/media/image-cache";
import { getPerformanceSettings } from "@/lib/performance";
import { can } from "@/lib/permissions";
import { PerformanceForm } from "./performance-form";

export const metadata: Metadata = { title: "Performance" };
export const dynamic = "force-dynamic";

export default async function PerformancePage() {
  const admin = await requirePermission("Setting", "view");
  const [settings, cache] = await Promise.all([getPerformanceSettings(), imageCacheSize()]);
  return <PerformanceForm initial={settings} cache={cache} readOnly={!can(admin.access, "Setting", "update")} />;
}
