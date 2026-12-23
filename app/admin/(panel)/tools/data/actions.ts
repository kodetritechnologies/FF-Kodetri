"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { BACKUP_SECTIONS, SECTION_PERMISSION, type BackupSection } from "@/lib/data-sync/backup";
import { finishSyncLog, startSyncLog } from "@/lib/data-sync/log";
import { deleteSections, forgetDeleted, listDeletedBackups, restoreDeleted } from "@/lib/data-sync/wipe";
import { can } from "@/lib/permissions";

type Result = { ok: boolean; message: string };

/** Data Management → Delete Data: a backup is kept first, then the sections are removed. */
export async function deleteDataAction(sections: string[], confirm: string): Promise<Result> {
  const actor = await authorize("DataTools", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete data." };
  if (String(confirm ?? "").trim() !== "DELETE") return { ok: false, message: 'Type DELETE in the box to confirm.' };
  const chosen = BACKUP_SECTIONS.map((section) => section.key).filter((key) => (Array.isArray(sections) ? sections : []).includes(key)) as BackupSection[];
  if (!chosen.length) return { ok: false, message: "Choose at least one section to delete." };
  const refused = chosen.filter((key) => !can(actor.access, SECTION_PERMISSION[key], "delete"));
  if (refused.length) return { ok: false, message: `You do not have permission to delete: ${refused.join(", ")}.` };
  try {
    const meta = await deleteSections(chosen, actor.name);
    const total = Object.values(meta.counts).reduce((sum, value) => sum + value, 0);
    const what = Object.entries(meta.counts).filter(([, value]) => value).map(([label, value]) => `${value} ${label}`).join(", ") || "nothing";
    await logActivity({ module: "DataTools", action: "deleted", actorId: actor.id, actorName: actor.name, summary: `Deleted data (${chosen.join(", ")}): ${what}. A backup was kept.` });
    revalidatePath("/admin", "layout");
    return { ok: true, message: `Deleted ${total} item(s): ${what}. A backup was kept; you can restore it below.` };
  } catch (error) {
    return { ok: false, message: (error as Error).message || "The data could not be deleted." };
  }
}

/** "Restore" a deleted backup with the normal import (items here again are skipped). */
export async function restoreDeletedAction(id: string): Promise<Result> {
  const actor = await authorize("DataTools", "create");
  if (!actor) return { ok: false, message: "You do not have permission to restore data." };
  const meta = (await listDeletedBackups()).find((row) => row.id === id);
  if (!meta) return { ok: false, message: "Backup not found." };
  const refused = meta.sections.filter((key) => !can(actor.access, SECTION_PERMISSION[key], "create"));
  if (refused.length) return { ok: false, message: `You do not have permission to restore: ${refused.join(", ")}.` };
  const logId = await startSyncLog({ action: "Import", what: "Restore deleted data", source: "Backup", fileName: `${id}.zip`, actor: { id: actor.id, name: actor.name }, userAgent: "" });
  try {
    const { summary } = await restoreDeleted(id, actor.name, actor.id);
    await finishSyncLog(logId ?? null, { total: summary.created + summary.skipped + summary.failed, ok: summary.created, failed: summary.failed, skipped: summary.skipped, errors: summary.errors });
    await logActivity({ module: "DataTools", action: "restored", actorId: actor.id, actorName: actor.name, summary: `Restored deleted data from ${meta.at.slice(0, 10)}: ${summary.created} item(s) back` });
    revalidatePath("/admin", "layout");
    return { ok: true, message: `Restored ${summary.created} item(s)${summary.skipped ? `, ${summary.skipped} were here already` : ""}${summary.failed ? `, ${summary.failed} failed` : ""}.` };
  } catch (error) {
    await finishSyncLog(logId ?? null, { total: 0, ok: 0, failed: 0, skipped: 0, errors: [] }, (error as Error).message);
    return { ok: false, message: (error as Error).message || "The backup could not be restored." };
  }
}

/** Removes a deleted-data backup for good. */
export async function forgetDeletedAction(id: string): Promise<Result> {
  const actor = await authorize("DataTools", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  await forgetDeleted(String(id ?? ""));
  await logActivity({ module: "DataTools", action: "deleted", actorId: actor.id, actorName: actor.name, summary: "Removed a deleted-data backup" });
  revalidatePath("/admin/tools/data");
  return { ok: true, message: "Backup removed." };
}
