import "server-only";
import { connectDb } from "@/lib/db";
import { siteCached } from "@/lib/site/site-cache";
import { Region } from "@/models/Region";

/** Active regions under a parent (null = countries), by name. */
export function regionChildren(parent: string | null) {
  return siteCached(`api:regions:${parent ?? "countries"}`, async () => {
    await connectDb();
    const rows = await Region.find(parent ? { parent, is_active: true } : { type: "country", is_active: true }).select("name code type parent").sort({ name: 1 }).lean();
    return rows.map((row) => ({ id: String(row._id), name: row.name, code: row.code, type: row.type }));
  });
}
