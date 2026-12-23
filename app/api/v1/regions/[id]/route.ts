import { isObjectId, preflight, v1 } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { fail, ok } from "@/lib/http/response";
import { Region } from "@/models/Region";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/v1/regions/:id: one country, state or city, with its parent. */
export const GET = v1(async (_request: Request, { params }: Ctx) => {
  const id = (await params).id;
  if (!isObjectId(id)) return fail("Region not found.", 404, "not_found");
  await connectDb();
  const row = await Region.findOne({ _id: id, is_active: true }).select("name code type parent").lean();
  if (!row) return fail("Region not found.", 404, "not_found");
  const parent = row.parent ? await Region.findById(row.parent).select("name type").lean() : null;
  return ok({ id: String(row._id), name: row.name, code: row.code, type: row.type, parent: parent ? { id: String(parent._id), name: parent.name, type: parent.type } : null });
});

export const OPTIONS = preflight;
