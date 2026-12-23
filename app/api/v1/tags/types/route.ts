import { preflight, v1 } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { Tag } from "@/models/Tag";

/** GET /api/v1/tags/types: the kinds of tags in use (blog, product, ...) with how many each has. */
export const GET = v1(async () => {
  await connectDb();
  const rows = await Tag.aggregate<{ _id: string; count: number }>([{ $group: { _id: "$type", count: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
  return ok(rows.map((row) => ({ type: row._id, count: row.count })));
});

export const OPTIONS = preflight;
