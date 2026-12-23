import "server-only";
import { connectDb } from "@/lib/db";
import { Category } from "@/models/Category";
import { Product } from "@/models/Product";

export async function couponChoices() {
  await connectDb();
  const [products, categories] = await Promise.all([Product.find({ deleted_at: null }).sort({ name: 1 }).limit(1000).select("name").lean(), Category.find({ type: "product" }).sort({ name: 1 }).select("name").lean()]);
  return { products: products.map((row) => ({ id: String(row._id), name: row.name })), categories: categories.map((row) => ({ id: String(row._id), name: row.name })) };
}
