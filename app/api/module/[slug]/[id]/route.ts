import { logActivity } from "@/lib/activity";
import { getClientIp } from "@/lib/http/request";
import { fail, ok, route } from "@/lib/http/response";
import { apiModule, checkApiKey, findRecord, serializeRecords } from "@/lib/modules/api";
import { refreshModule, saveRecord } from "@/lib/modules/save";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Revision } from "@/models/Revision";

type Context = { params: Promise<{ slug: string; id: string }> };

/** GET /api/module/<slug>/<id or slug>: one active record. */
export const GET = route(async (request: Request, { params }: Context) => {
  await enforceRateLimit({ scope: "module-api", identifier: getClientIp(request.headers), max: 120, windowMs: 60 * 1000 });
  const { slug, id } = await params;
  const def = await apiModule(slug);
  if (!def) return fail("Module not found.", 404, "not_found");
  const record = await findRecord(def, id);
  if (!record) return fail("Record not found.", 404, "not_found");
  return ok((await serializeRecords(def, [record.toObject()]))[0]);
});

/** PUT /api/module/<slug>/<id>: changes the fields sent; the rest keep their values. Needs x-api-key. */
export const PUT = route(async (request: Request, { params }: Context) => {
  await enforceRateLimit({ scope: "module-api-write", identifier: getClientIp(request.headers), max: 60, windowMs: 60 * 1000 });
  const { slug, id } = await params;
  const def = await apiModule(slug);
  if (!def) return fail("Module not found.", 404, "not_found");
  const denied = await checkApiKey(request, def);
  if (denied) return denied;
  const record = await findRecord(def, id, true);
  if (!record) return fail("Record not found.", 404, "not_found");
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Send the changes as a JSON object.", 400);
  const { status, slug: newSlug, ...values } = body;
  const result = await saveRecord(def, { id: String(record._id), values, status, slug: newSlug }, { id: null, name: "API" }, { partial: true, source: "API" });
  if (!result.ok) return fail(result.message, 422, "validation_failed", result.errors);
  refreshModule(def);
  const saved = await ModuleRecord.findById(record._id).lean();
  return ok((await serializeRecords(def, [saved]))[0]);
});

/** DELETE /api/module/<slug>/<id>: to the Trash with Soft Delete on, otherwise for good. Needs x-api-key. */
export const DELETE = route(async (request: Request, { params }: Context) => {
  await enforceRateLimit({ scope: "module-api-write", identifier: getClientIp(request.headers), max: 60, windowMs: 60 * 1000 });
  const { slug, id } = await params;
  const def = await apiModule(slug);
  if (!def) return fail("Module not found.", 404, "not_found");
  const denied = await checkApiKey(request, def);
  if (denied) return denied;
  const record = await findRecord(def, id, true);
  if (!record) return fail("Record not found.", 404, "not_found");
  if (def.softDelete) await ModuleRecord.updateOne({ _id: record._id }, { $set: { deleted_at: new Date() } });
  else {
    await Revision.deleteMany({ model_name: `Module:${def.id}`, document: record._id });
    await ModuleRecord.deleteOne({ _id: record._id });
  }
  await logActivity({ module: "ModuleRecord", action: def.softDelete ? "trash" : "delete", actorName: "API", targetId: String(record._id), summary: `${def.name} record ${def.softDelete ? "moved to trash" : "deleted"} (API)`, meta: { module: def.slug } });
  refreshModule(def);
  return ok({ message: def.softDelete ? "Record moved to Trash" : "Record Deleted Successfully" });
});
