import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { getSiteUrl } from "@/lib/site";
import { connectDb } from "@/lib/db";
import { fail } from "@/lib/http/response";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { getModuleBySlug, type ModuleInfo } from "./load";
import { loadLookups, publicValues } from "./values";

/** The module behind /api/module/<slug>, when its API is switched on. */
export async function apiModule(slug: string): Promise<ModuleInfo | null> {
  const def = await getModuleBySlug(String(slug).toLowerCase());
  return def?.enableApi ? def : null;
}

/** Writing needs the module's key in the x-api-key header. Returns an error response, or null when allowed. */
export async function checkApiKey(request: Request, def: ModuleInfo): Promise<Response | null> {
  const sent = request.headers.get("x-api-key") ?? "";
  await connectDb();
  const stored = (await ModuleDef.findById(def.id).select("api_key_hash").lean())?.api_key_hash ?? "";
  if (!stored) return fail("Writing is not enabled for this module: create an API key in Module Builder first.", 403, "forbidden");
  const hash = createHash("sha256").update(sent).digest();
  const expected = Buffer.from(stored, "hex");
  if (!sent || hash.length !== expected.length || !timingSafeEqual(hash, expected)) return fail("Invalid API key.", 401, "unauthorized");
  return null;
}

/** Records as the API returns them: id, slug, status, dates and the field values. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- lean ModuleRecord rows
export async function serializeRecords(def: ModuleInfo, rows: any[]) {
  const [lookups, origin] = await Promise.all([loadLookups(def, rows), getSiteUrl()]);
  return rows.map((row) => ({
    id: String(row._id),
    slug: row.slug,
    ...(def.statusColumn ? { status: row.status } : {}),
    ...(def.publicPage && row.slug ? { url: `${origin}/${def.slug}/${row.slug}` } : {}),
    created_at: row.created_at,
    updated_at: row.updated_at,
    data: publicValues(def, (row.data ?? {}) as Record<string, unknown>, lookups, origin),
  }));
}

/** One record by id or slug; only active ones unless `any`. */
export async function findRecord(def: ModuleInfo, idOrSlug: string, any = false) {
  await connectDb();
  const key = String(idOrSlug).toLowerCase();
  const match = /^[0-9a-f]{24}$/.test(key) ? { _id: key } : { slug: key };
  return ModuleRecord.findOne({ module: def.id, deleted_at: null, ...match, ...(any || !def.statusColumn ? {} : { status: "active" }) });
}
