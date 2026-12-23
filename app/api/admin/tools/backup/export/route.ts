import { logActivity } from "@/lib/activity";
import { getCurrentAdmin } from "@/lib/auth/current";
import { allowedSections, BACKUP_SECTIONS, exportBackup, type BackupSection, type ExportRequest } from "@/lib/data-sync/backup";
import { finishSyncLog, startSyncLog } from "@/lib/data-sync/log";
import { assertSameOrigin } from "@/lib/http/request";
import { can } from "@/lib/permissions";

export const maxDuration = 300;

/** Data Management → Export Data: the chosen sections as a .zip download. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "DataTools", "view")) return Response.json({ error: "You do not have permission to export." }, { status: 403 });
  const body = (await request.json().catch(() => null)) as { sections?: Record<string, unknown>; moduleRecords?: unknown } | null;
  const sections: ExportRequest["sections"] = {};
  const allowed = allowedSections(admin.access, "view");
  for (const section of BACKUP_SECTIONS) {
    const value = body?.sections?.[section.key];
    if (value && !allowed.has(section.key))
      return Response.json({ error: `You do not have permission to export ${section.label}.` }, { status: 403 });
    if (value === "all") sections[section.key as BackupSection] = "all";
    else if (Array.isArray(value)) sections[section.key as BackupSection] = value.map(String).slice(0, 5000);
  }
  if (Object.values(sections).every((value) => !value || (Array.isArray(value) && value.length === 0)))
    return Response.json({ error: "No items selected for export" }, { status: 400 });
  const moduleRecords = Array.isArray(body?.moduleRecords) ? body.moduleRecords.map(String) : [];
  const day = new Date().toISOString().slice(0, 10);
  const fileName = `backup-${day}.zip`;
  const logId = await startSyncLog({ action: "Export", what: "Backup", source: "Backup (.zip)", fileName, actor: { id: admin.id, name: admin.name }, userAgent: request.headers.get("user-agent") ?? "" });
  try {
    const { zip, count, summary } = await exportBackup({ sections, moduleRecords });
    await finishSyncLog(logId, { total: count, ok: count, failed: 0 });
    await logActivity({ module: "DataTools", action: "export", actorId: admin.id, actorName: admin.name, summary: `Exported a backup: ${summary}` });
    return new Response(new Uint8Array(zip), {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${fileName}"`, "Cache-Control": "no-store" },
    });
  } catch (error) {
    await finishSyncLog(logId, { total: 0, ok: 0, failed: 0 }, (error as Error).message);
    return Response.json({ error: "Failed to export data" }, { status: 500 });
  }
}
