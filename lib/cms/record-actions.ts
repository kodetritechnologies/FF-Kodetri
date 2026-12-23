"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { cacheInvalidateTag } from "@/lib/cache";
import { connectDb } from "@/lib/db";
import type { Action } from "@/lib/permissions";
import { resolveRecordModule } from "./registry";

export type RecordAction = "trash" | "restore" | "delete" | "empty-trash";

export interface RecordActionResult {
  ok: boolean;
  message: string;
}

const NEEDS: Record<RecordAction, Action> = {
  trash: "trash",
  restore: "trash",
  delete: "delete",
  "empty-trash": "delete",
};

const MAX_IDS = 100;

/** Trash, restore or permanently delete records of any registered module. */
export async function recordAction(
  moduleKey: string,
  action: RecordAction,
  ids: string[],
): Promise<RecordActionResult> {
  const entry = await resolveRecordModule(String(moduleKey));
  if (!entry || !(action in NEEDS)) return { ok: false, message: "Invalid action" };

  // Without a trash, "Move to Trash" deletes, so it needs the delete permission.
  const needs = entry.noTrash && action === "trash" ? "delete" : NEEDS[action];
  const actor = await authorize(entry.module, needs);
  if (!actor) return { ok: false, message: "You do not have permission to do that." };

  const clean = [...new Set(ids)].filter((id) => /^[0-9a-f]{24}$/.test(id));
  if (action !== "empty-trash") {
    if (clean.length === 0) return { ok: false, message: `No ${entry.label} selected` };
    if (clean.length > MAX_IDS)
      return { ok: false, message: `Select at most ${MAX_IDS} items at a time.` };
  }

  await connectDb();
  let count = 0;
  let message = "";

  const scope = entry.scope ?? {};
  if (entry.noTrash && (action === "restore" || action === "empty-trash"))
    return { ok: false, message: "Invalid action" };
  if (entry.noTrash && action === "trash" && !entry.scope)
    return { ok: false, message: "Invalid action" };
  if (action === "trash" && entry.noTrash) {
    // Module Builder modules with Soft Delete off: "Move to Trash" deletes straight away.
    const doomed = { _id: { $in: clean }, ...scope };
    const refusal = await entry.beforeDelete?.(clean);
    if (typeof refusal === "string") return { ok: false, message: refusal };
    const result = await entry.model.deleteMany(doomed);
    count = result.deletedCount;
    message = count === 1 ? "Record Deleted Successfully" : `${count} ${entry.label}(s) deleted`;
  } else if (action === "trash") {
    const result = await entry.model.updateMany(
      { _id: { $in: clean }, deleted_at: null, ...scope },
      { $set: { deleted_at: new Date() } },
    );
    count = result.modifiedCount;
    message = `${count} ${entry.label}(s) moved to trash`;
  } else if (action === "restore") {
    const result = await entry.model.updateMany(
      { _id: { $in: clean }, deleted_at: { $ne: null }, ...scope },
      { $set: { deleted_at: null } },
    );
    count = result.modifiedCount;
    message = `${count} ${entry.label}(s) restored`;
  } else if (action === "delete") {
    // Only trashed records can be deleted for good: two deliberate steps, never one.
    // Logs have no trash, so they are deleted directly.
    const filter = entry.noTrash
      ? { _id: { $in: clean }, ...scope }
      : { _id: { $in: clean }, deleted_at: { $ne: null }, ...scope };
    if (entry.beforeDelete) {
      const doomed = await entry.model.find(filter).select("_id").lean();
      const refusal = await entry.beforeDelete(doomed.map((row) => String(row._id)));
      if (typeof refusal === "string") return { ok: false, message: refusal };
    }
    const result = await entry.model.deleteMany(filter);
    count = result.deletedCount;
    message = `${count} ${entry.label}(s) permanently deleted`;
  } else {
    const filter = { deleted_at: { $ne: null }, ...scope };
    if (entry.beforeDelete) {
      const doomed = await entry.model.find(filter).select("_id").lean();
      const refusal = await entry.beforeDelete(doomed.map((row) => String(row._id)));
      if (typeof refusal === "string") return { ok: false, message: refusal };
    }
    const result = await entry.model.deleteMany(filter);
    count = result.deletedCount;
    message = "Trash emptied successfully!";
  }

  await logActivity({
    module: entry.module,
    action,
    actorId: actor.id,
    actorName: actor.name,
    summary: action === "empty-trash" ? `Emptied ${entry.label} trash (${count})` : message,
    meta: { ids: clean },
  });
  await cacheInvalidateTag(`cms:${entry.key}`);
  revalidatePath(entry.basePath);
  if (entry.revalidate) revalidatePath(entry.revalidate, "layout");
  return { ok: true, message };
}
