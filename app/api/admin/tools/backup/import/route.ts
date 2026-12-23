import { logActivity } from "@/lib/activity";
import { getCurrentAdmin } from "@/lib/auth/current";
import { allowedSections, importBackup } from "@/lib/data-sync/backup";
import { finishSyncLog, startSyncLog } from "@/lib/data-sync/log";
import { assertSameOrigin } from "@/lib/http/request";
import { can } from "@/lib/permissions";
import { revalidatePath } from "next/cache";

export const maxDuration = 300;
const MAX_BYTES = 60 * 1024 * 1024;

/** Data Management → Import Data: a backup .zip made by Export Data. */
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "DataTools", "create")) return Response.json({ error: "You do not have permission to import." }, { status: 403 });
  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File) || file.size === 0) return Response.json({ error: "Please upload a backup file" }, { status: 400 });
  if (!/\.zip$/i.test(file.name)) return Response.json({ error: "Accepts .zip export files only" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "The file is larger than 60 MB." }, { status: 400 });
  const duplicates = form!.get("duplicates") === "copy" ? "copy" : "skip";
  const logId = await startSyncLog({ action: "Import", what: "Backup", source: "Backup (.zip)", fileName: file.name, actor: { id: admin.id, name: admin.name }, userAgent: request.headers.get("user-agent") ?? "" });
  try {
    const summary = await importBackup(new Uint8Array(await file.arrayBuffer()), duplicates, admin.id, allowedSections(admin.access, "create"));
    const total = summary.created + summary.skipped + summary.failed;
    await finishSyncLog(logId, { total, ok: summary.created, failed: summary.failed, skipped: summary.skipped, errors: summary.errors });
    await logActivity({ module: "DataTools", action: "import", actorId: admin.id, actorName: admin.name, summary: `Imported a backup: ${summary.created} created, ${summary.skipped} skipped, ${summary.failed} failed` });
    revalidatePath("/", "layout");
    const message =
      total === 0
        ? "The backup holds no items."
        : summary.created === 0 && summary.failed > 0
          ? `Import failed: 0 of ${total} items were imported.`
          : summary.failed > 0
            ? `Data partially imported (${summary.created}/${total} items).`
            : `Data imported successfully (${summary.created} items${summary.skipped ? `, ${summary.skipped} already there and skipped` : ""}).`;
    return Response.json({ ok: summary.failed === 0 || summary.created > 0, message, summary });
  } catch (error) {
    await finishSyncLog(logId, { total: 0, ok: 0, failed: 0 }, (error as Error).message);
    return Response.json({ error: (error as Error).message || "Failed to import data" }, { status: 400 });
  }
}
