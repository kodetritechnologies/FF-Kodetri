import "server-only";
import { connectDb } from "@/lib/db";
import { clearWebsiteCache, siteCached } from "@/lib/site/site-cache";
import { ensureWebsiteRegions } from "@/lib/store/regions-seed";
import { Region } from "@/models/Region";

/** Active regions under a parent (null = countries), by name. Auto-seeds starter regions if empty. */
export async function regionChildren(parent: string | null) {
  const query = () =>
    Region.find(parent ? { parent, is_active: true } : { type: "country", is_active: true })
      .select("name code type parent")
      .sort({ name: 1 })
      .lean();

  const rows = await siteCached(`api:regions:${parent ?? "countries"}`, async () => {
    await connectDb();
    if (!parent) await ensureWebsiteRegions();
    const docs = await query();
    return docs.map((row) => ({
      id: String(row._id),
      name: row.name,
      code: row.code,
      type: row.type,
    }));
  });

  if (!parent && rows.length === 0) {
    await connectDb();
    const seeded = await ensureWebsiteRegions();
    const fresh = await query();
    if (seeded || fresh.length > 0) {
      await clearWebsiteCache();
      return fresh.map((row) => ({
        id: String(row._id),
        name: row.name,
        code: row.code,
        type: row.type,
      }));
    }
  }

  return rows;
}
