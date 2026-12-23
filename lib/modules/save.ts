import "server-only";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { cacheInvalidateTag } from "@/lib/cache";
import { recordRevision } from "@/lib/cms/revisions";
import { toSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { ModuleRecord } from "@/models/ModuleRecord";
import { fieldTitle } from "./fields";
import type { ModuleInfo } from "./load";
import { cleanRecordInput, recordTitle } from "./values";

export type SaveResult = { ok: boolean; message: string; id?: string; errors?: Record<string, string> };

const isRow = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The values a revision compares: the fields, the slug and the status. */
export const snapshot = (record: { slug?: string; status?: string; data?: unknown }) => ({
  ...((record.data ?? {}) as Record<string, unknown>),
  slug: record.slug ?? "",
  status: record.status ?? "active",
});

/** Fields a revision keeps (never passwords). */
export const revisionFields = (def: ModuleInfo) => [
  ...def.fields.filter((field) => !(field.type === "input" && field.input_type === "password")).map((field) => field.name),
  "slug",
  "status",
];

/** A slug no other record of this module uses: "base", "base-1", "base-2", ... */
export async function freeSlug(def: ModuleInfo, base: string, excludeId?: string): Promise<string> {
  const root = base || "record";
  for (let n = 0; n < 500; n++) {
    const candidate = n === 0 ? root : `${root}-${n}`;
    const taken = await ModuleRecord.exists({ module: def.id, slug: candidate, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });
    if (!taken) return candidate;
  }
  return `${root}-${Date.now()}`;
}

/** Refreshes the admin and website pages that show this module's records. */
export function refreshModule(def: ModuleInfo) {
  revalidatePath(def.basePath, "layout");
  if (def.publicPage) revalidatePath(`/${def.slug}`, "layout");
  void cacheInvalidateTag(`module:${def.slug}`);
}

/**
 * Creates (no id) or updates a record, after the caller checked permissions.
 * `partial`: fields left out of `values` keep their saved value (the API's PUT).
 */
export async function saveRecord(
  def: ModuleInfo,
  input: Record<string, unknown>,
  actor: { id: string | null; name: string },
  options: { partial?: boolean; source?: string } = {},
): Promise<SaveResult> {
  await connectDb();
  const id = String(input.id ?? "");
  const existing = id ? await ModuleRecord.findOne({ _id: id, module: def.id, deleted_at: null }) : null;
  if (id && !existing) return { ok: false, message: "Record not found" };

  const saved = (existing?.data as Record<string, unknown>) ?? {};
  const sent = isRow(input.values) ? input.values : {};
  const values = options.partial ? { ...saved, ...sent } : sent;
  const { data, errors } = await cleanRecordInput(def, values, saved);

  let slug = existing?.slug ?? "";
  if (def.type === "multi_page") {
    const typed = toSlug(String(input.slug ?? ""));
    const source = def.slugKey ? toSlug(String(data[def.slugKey] ?? "")) : "";
    const field = def.fields.find((item) => item.name === def.slugKey);
    if (!typed && !source && !existing?.slug) {
      if (field && !errors[field.name]) errors[field.name] = `${fieldTitle(field)} is required: the record's address is made from it.`;
      else if (!field) errors.slug = "Slug is required";
    } else slug = await freeSlug(def, typed || existing?.slug || source, existing ? String(existing._id) : undefined);
  }
  if (Object.keys(errors).length > 0) return { ok: false, message: Object.values(errors).join("\n"), errors };

  const status = def.statusColumn
    ? input.status === "inactive" || (input.status === undefined && existing?.status === "inactive")
      ? "inactive"
      : "active"
    : "active";
  const before = existing ? snapshot(existing.toObject()) : null;
  const doc = existing ?? new ModuleRecord({ module: def.id });
  doc.set({ slug, status, data });
  doc.markModified("data");
  try {
    await doc.save();
  } catch (error) {
    if ((error as { code?: number }).code === 11000)
      return { ok: false, message: "Another record already uses this slug.", errors: { slug: "Another record already uses this slug." } };
    throw error;
  }

  if (def.manageRevision && before)
    await recordRevision({
      modelName: `Module:${def.id}`,
      documentId: String(doc._id),
      before,
      after: snapshot(doc.toObject()),
      fields: revisionFields(def),
      actor,
    });
  await logActivity({
    module: "ModuleRecord",
    action: existing ? "updated" : "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(doc._id),
    summary: `${existing ? "Updated" : "Created"} ${def.name} record "${recordTitle(def.slugKey, doc.toObject())}"${options.source ? ` (${options.source})` : ""}`,
    meta: { module: def.slug },
  });
  return { ok: true, message: existing ? "Record updated successfully!" : "Record created successfully", id: String(doc._id) };
}
