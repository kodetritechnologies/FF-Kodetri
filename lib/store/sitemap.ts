import "server-only";
import { getSite } from "@/lib/site";
import { Product } from "@/models/Product";
import { publicProductFilter } from "./catalog";

/** /shop and every product in the shop (not those marked noindex), on store websites. */
export async function storeSitemapEntries(now: Date): Promise<Array<{ path: string; updatedAt: Date; priority?: number; changeFrequency?: "daily" | "weekly" | "monthly" }>> {
  if ((await getSite())?.type !== "ecommerce") return [];
  const products = await Product.find({ ...publicProductFilter(now), robots_meta: { $not: /noindex/i } }).select("slug updated_at").limit(20_000).lean();
  return [{ path: "/shop", updatedAt: now, priority: 0.9, changeFrequency: "daily" }, ...products.map((product) => ({ path: `/product/${product.slug}`, updatedAt: product.updated_at, priority: 0.8, changeFrequency: "weekly" as const }))];
}
