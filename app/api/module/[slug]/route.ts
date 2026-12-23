import { getClientIp } from "@/lib/http/request";
import { fail, ok, route } from "@/lib/http/response";
import { connectDb } from "@/lib/db";
import { apiModule, checkApiKey, serializeRecords } from "@/lib/modules/api";
import { refreshModule, saveRecord } from "@/lib/modules/save";
import { searchFilter } from "@/lib/paginate";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { ModuleRecord } from "@/models/ModuleRecord";

type Context = { params: Promise<{ slug: string }> };

/** GET /api/module/<slug>: active records, newest first. ?page=&limit=&q= */
export const GET = route(async (request: Request, { params }: Context) => {
  await enforceRateLimit({ scope: "module-api", identifier: getClientIp(request.headers), max: 120, windowMs: 60 * 1000 });
  const def = await apiModule((await params).slug);
  if (!def) return fail("Module not found.", 404, "not_found");
  const url = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "", 10) || 20));
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "", 10) || 1);
  const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
  const searchable = ["slug", ...def.fields.filter((field) => field.enable_search).map((field) => `data.${field.name}`)];
  const filter: Record<string, unknown> = { module: def.id, deleted_at: null, ...(def.statusColumn ? { status: "active" } : {}), ...searchFilter(q, searchable) };
  await connectDb();
  const [total, rows] = await Promise.all([
    ModuleRecord.countDocuments(filter),
    ModuleRecord.find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).lean(),
  ]);
  return ok({ items: await serializeRecords(def, rows), page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
});

/** POST /api/module/<slug>: creates a record from a JSON body of field values. Needs x-api-key. */
export const POST = route(async (request: Request, { params }: Context) => {
  await enforceRateLimit({ scope: "module-api-write", identifier: getClientIp(request.headers), max: 60, windowMs: 60 * 1000 });
  const def = await apiModule((await params).slug);
  if (!def) return fail("Module not found.", 404, "not_found");
  const denied = await checkApiKey(request, def);
  if (denied) return denied;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail("Send the record as a JSON object.", 400);
  if (def.type === "single_page" && (await ModuleRecord.exists({ module: def.id, deleted_at: null })))
    return fail("This module holds one record only. Change it with PUT.", 409, "conflict");
  const { status, slug, ...values } = body;
  const result = await saveRecord(def, { values, status, slug }, { id: null, name: "API" }, { source: "API" });
  if (!result.ok) return fail(result.message, 422, "validation_failed", result.errors);
  refreshModule(def);
  const created = await ModuleRecord.findById(result.id).lean();
  return ok((await serializeRecords(def, [created]))[0], { status: 201 });
});
