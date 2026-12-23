import { origin, preflight, v1 } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { ModuleDef } from "@/models/ModuleDef";

/** GET /api/v1/modules: Module Builder modules that have "Enable API" on, with their addresses. */
export const GET = v1(async () => {
  await connectDb();
  const rows = await ModuleDef.find({ deleted_at: null, enable_api: true }).select("name slug type").sort({ name: 1 }).lean();
  return ok(rows.map((row) => ({ name: row.name, slug: row.slug, type: row.type, records: `${origin()}/api/module/${row.slug}` })));
});

export const OPTIONS = preflight;
