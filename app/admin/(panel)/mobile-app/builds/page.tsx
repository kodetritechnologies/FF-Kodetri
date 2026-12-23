import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { previewState } from "@/lib/mobile-app/preview";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { MobileAppBuild } from "@/models/MobileAppBuild";
import { BuildsScreen } from "./builds-screen";

export const metadata: Metadata = { title: "Release Builds" };
export const dynamic = "force-dynamic";

const PER_PAGE = 20;

export default async function MobileBuildsPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const admin = await requirePermission("MobileApp", "view");
  const page = Math.max(1, Number.parseInt((await searchParams).page ?? "", 10) || 1);
  await connectDb();
  const [rows, total, site, preview] = await Promise.all([
    MobileAppBuild.find().sort({ created_at: -1 }).skip((page - 1) * PER_PAGE).limit(PER_PAGE).select("-log").lean(),
    MobileAppBuild.countDocuments(),
    getSite(),
    previewState(),
  ]);
  return (
    <BuildsScreen
      // A new or finished build gives the screen fresh rows (its own copy only tracks live status).
      key={rows.map((row) => `${row._id}:${row.status}`).join(",")}
      page={page}
      pages={Math.max(1, Math.ceil(total / PER_PAGE))}
      can={{ create: can(admin.access, "MobileApp", "create"), delete: can(admin.access, "MobileApp", "delete"), update: can(admin.access, "MobileApp", "update") }}
      preview={{ status: preview.status, error: preview.error, finished: preview.finished_at ? formatDateTime(preview.finished_at, site?.timezone) : "" }}
      builds={rows.map((row) => ({
        id: String(row._id),
        type: row.type,
        format: row.format,
        appName: row.app_name,
        packageName: row.package_name,
        version: `${row.version_name} (${row.version_code})`,
        status: row.status,
        error: row.error,
        size: row.size,
        hasFile: !!row.artifact,
        by: row.created_by_name,
        created: formatDateTime((row as unknown as { created_at: Date }).created_at, site?.timezone),
      }))}
    />
  );
}
