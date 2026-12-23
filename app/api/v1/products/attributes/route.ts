import { preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { publicProductFilter } from "@/lib/store/catalog";
import { requestNow } from "@/lib/site/now";
import { Product } from "@/models/Product";

/** GET /api/v1/products/attributes: option names and values of the shop's products (Color, Size...), for filters. */
export const GET = storeV1(async () => {
  await connectDb();
  const rows = await Product.aggregate<{ _id: string; values: string[] }>([
    { $match: { ...publicProductFilter(requestNow()), type: "variable" } },
    { $unwind: "$attributes" },
    { $unwind: "$attributes.values" },
    { $group: { _id: "$attributes.name", values: { $addToSet: "$attributes.values" } } },
    { $sort: { _id: 1 } },
  ]);
  return ok(rows.filter((row) => row._id).map((row) => ({ name: row._id, values: row.values.sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) })));
});

export const OPTIONS = preflight;
