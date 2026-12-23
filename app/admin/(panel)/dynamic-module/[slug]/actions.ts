"use server";

import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { authorize, getCurrentAdmin } from "@/lib/auth/current";
import type { RecordActionResult } from "@/lib/cms/record-actions";
import { recordRevision } from "@/lib/cms/revisions";
import { connectDb } from "@/lib/db";
import { SYSTEM_COLUMNS, mergeListColumns, type ListColumn } from "@/lib/modules/fields";
import { getModuleBySlug } from "@/lib/modules/load";
import { freeSlug, refreshModule, revisionFields, saveRecord, snapshot, type SaveResult } from "@/lib/modules/save";
import { recordTitle } from "@/lib/modules/values";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Region } from "@/models/Region";
import { Revision } from "@/models/Revision";

const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);
const isRow = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Creates or updates one record of a module. */
export async function saveRecordAction(moduleSlug: string, input: unknown): Promise<SaveResult> {
  const def = await getModuleBySlug(String(moduleSlug));
  if (!def) return { ok: false, message: "Module not found" };
  if (!isRow(input)) return { ok: false, message: "Nothing to save." };
  await connectDb();
  let id = String(input.id ?? "");
  if (id && !isId(id)) return { ok: false, message: "Record not found" };
  // A single page module has one record: saving again always updates it.
  if (def.type === "single_page" && !id) {
    const only = await ModuleRecord.findOne({ module: def.id, deleted_at: null }).select("_id").lean();
    if (only) id = String(only._id);
  }
  const actor = await authorize(def.permission, id ? "update" : "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const result = await saveRecord(def, { ...input, id }, { id: actor.id, name: actor.name });
  if (result.ok) refreshModule(def);
  return result;
}

/** The Active/Inactive select in the record list. */
export async function setRecordStatusAction(moduleSlug: string, id: string, status: string): Promise<RecordActionResult> {
  const def = await getModuleBySlug(String(moduleSlug));
  if (!def || !def.statusColumn) return { ok: false, message: "Module not found" };
  const actor = await authorize(def.permission, "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(String(id)) || !["active", "inactive"].includes(status)) return { ok: false, message: "Record not found" };
  await connectDb();
  const record = await ModuleRecord.findOne({ _id: id, module: def.id, deleted_at: null });
  if (!record) return { ok: false, message: "Record not found" };
  const before = snapshot(record.toObject());
  record.status = status as "active" | "inactive";
  await record.save();
  if (def.manageRevision)
    await recordRevision({
      modelName: `Module:${def.id}`,
      documentId: id,
      before,
      after: snapshot(record.toObject()),
      fields: ["status"],
      actor: { id: actor.id, name: actor.name },
    });
  refreshModule(def);
  return { ok: true, message: `Status changed to ${status === "active" ? "Active" : "Inactive"}` };
}

/** "Customise Fields": which columns the record list shows, in which order, stacked how. */
export async function saveListColumnsAction(moduleSlug: string, input: unknown): Promise<RecordActionResult> {
  const def = await getModuleBySlug(String(moduleSlug));
  if (!def) return { ok: false, message: "Module not found" };
  const actor = await authorize(def.permission, "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const known = new Set([...def.fields.map((field) => field.name), ...SYSTEM_COLUMNS.map((column) => column.name)]);
  const used = new Set<string>();
  const columns: ListColumn[] = [];
  for (const raw of Array.isArray(input) ? input.slice(0, 200) : []) {
    if (!isRow(raw)) continue;
    const name = String(raw.name ?? "");
    if (!known.has(name) || used.has(name)) continue;
    used.add(name);
    const children = (Array.isArray(raw.children) ? raw.children : [])
      .map(String)
      .filter((child) => known.has(child) && !used.has(child))
      .slice(0, 2);
    if (Array.isArray(raw.children) && raw.children.length > 2) return { ok: false, message: "Each parent can only have up to 2 children." };
    children.forEach((child) => used.add(child));
    columns.push({ name, show: raw.show === true, children });
  }
  await connectDb();
  await ModuleDef.updateOne(
    { _id: def.id },
    { $set: { list_columns: mergeListColumns(columns, def.fields, { status: def.statusColumn }) } },
  );
  refreshModule(def);
  return { ok: true, message: "Columns saved" };
}

/** Puts the list columns back to what the fields say ("Show Column"). */
export async function resetListColumnsAction(moduleSlug: string): Promise<RecordActionResult> {
  const def = await getModuleBySlug(String(moduleSlug));
  if (!def) return { ok: false, message: "Module not found" };
  const actor = await authorize(def.permission, "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  await connectDb();
  await ModuleDef.updateOne({ _id: def.id }, { $set: { list_columns: mergeListColumns([], def.fields, { status: def.statusColumn }) } });
  refreshModule(def);
  return { ok: true, message: "Columns reset" };
}

/** A copy of a record with a new slug, so it can be saved next to the original. */
export async function duplicateRecordAction(moduleSlug: string, id: string): Promise<RecordActionResult> {
  const def = await getModuleBySlug(String(moduleSlug));
  if (!def || def.type === "single_page") return { ok: false, message: "Module not found" };
  const actor = await authorize(def.permission, "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(String(id))) return { ok: false, message: "Record not found" };
  await connectDb();
  const record = await ModuleRecord.findOne({ _id: id, module: def.id, deleted_at: null }).lean();
  if (!record) return { ok: false, message: "Record not found" };
  const copy = await new ModuleRecord({
    module: def.id,
    slug: await freeSlug(def, `${record.slug || "record"}-copy`),
    status: def.statusColumn ? "inactive" : "active",
    data: record.data,
  }).save();
  await logActivity({
    module: "ModuleRecord",
    action: "duplicated",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(copy._id),
    summary: `Duplicated ${def.name} record "${recordTitle(def.slugKey, record)}"`,
    meta: { module: def.slug },
  });
  refreshModule(def);
  return { ok: true, message: def.statusColumn ? "Record duplicated. The copy is Inactive until you check it." : "Record duplicated." };
}

/** Undoes one revision: the fields it changed go back to their old values. */
export async function restoreRecordRevisionAction(moduleSlug: string, id: string, revisionId: string): Promise<RecordActionResult> {
  const def = await getModuleBySlug(String(moduleSlug));
  if (!def) return { ok: false, message: "Module not found" };
  const actor = await authorize(def.permission, "update");
  if (!actor) return { ok: false, message: "You do not have permission to restore revisions." };
  if (!isId(String(id)) || !isId(String(revisionId))) return { ok: false, message: "Revision not found" };
  await connectDb();
  const [record, revision] = await Promise.all([
    ModuleRecord.findOne({ _id: id, module: def.id, deleted_at: null }),
    Revision.findOne({ _id: revisionId, model_name: `Module:${def.id}`, document: id }).lean(),
  ]);
  if (!record || !revision) return { ok: false, message: "Revision not found" };
  const before = snapshot(record.toObject());
  const data = { ...((record.data as Record<string, unknown>) ?? {}) };
  let changed = false;
  for (const [key, change] of Object.entries((revision.changes ?? {}) as Record<string, { old: unknown }>)) {
    // The slug is left alone: an old slug may now belong to another record.
    if (key === "slug") continue;
    if (key === "status") {
      if (def.statusColumn && (change.old === "active" || change.old === "inactive")) record.status = change.old;
    } else if (def.fields.some((field) => field.name === key)) data[key] = change.old;
    changed = true;
  }
  if (!changed) return { ok: false, message: "This revision could not be restored." };
  record.set("data", data);
  record.markModified("data");
  await record.save();
  await recordRevision({
    modelName: `Module:${def.id}`,
    documentId: id,
    before,
    after: snapshot(record.toObject()),
    fields: revisionFields(def),
    actor: { id: actor.id, name: actor.name },
  });
  refreshModule(def);
  // Back to the record, which now shows the restored values.
  redirect(def.type === "single_page" ? def.basePath : `${def.basePath}/${id}/edit`);
}

/** Regions under the given parents (countries when none), for the Region field. */
export async function regionChildrenAction(parents: string[]): Promise<Array<{ id: string; name: string; type: string; parent: string }>> {
  if (!(await getCurrentAdmin())) return [];
  await connectDb();
  const ids = (Array.isArray(parents) ? parents : []).map(String).filter(isId).slice(0, 200);
  const rows = await Region.find(ids.length ? { parent: { $in: ids } } : { parent: null, type: "country" })
    .select("name type parent")
    .sort({ name: 1 })
    .limit(3000)
    .lean();
  return rows.map((row) => ({ id: String(row._id), name: row.name, type: row.type, parent: row.parent ? String(row.parent) : "" }));
}
