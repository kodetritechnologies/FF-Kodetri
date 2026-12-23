import { preflight, v1 } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { siteCached } from "@/lib/site/site-cache";
import { Tag } from "@/models/Tag";

/** GET /api/v1/tags: ?type=blog (default all types). */
export const GET = v1(async (request: Request) => {
  const type = (new URL(request.url).searchParams.get("type") ?? "").trim().toLowerCase().slice(0, 40);
  const tags = await siteCached(`api:tags:${type}`, async () => {
    await connectDb();
    const rows = await Tag.find(type ? { type } : {}).sort({ name: 1 }).lean();
    return rows.map((row) => ({ id: String(row._id), name: row.name, slug: row.slug, type: row.type }));
  });
  return ok(tags);
});

export const OPTIONS = preflight;
