import { getCurrentAdmin } from "@/lib/auth/current";
import { logExport } from "@/lib/data-sync/log";
import { connectDb } from "@/lib/db";
import { getSiteUrl } from "@/lib/site";
import { mediaUrl } from "@/lib/files";
import { can } from "@/lib/permissions";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { File as FileModel } from "@/models/File";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Tag } from "@/models/Tag";

const cell = (value: string) => {
  // A leading = + - @ would run as a formula in Excel.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};
const strip = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const STATUS: Record<string, string> = { draft: "Draft", published: "Published", coming_soon: "Coming Soon", archived: "Archived" };

/** "Export": every product (not the trash) as CSV, one row per variant. */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "Product", "view")) return new Response("Not allowed", { status: 403 });
  await connectDb();
  const products = await Product.find({ deleted_at: null }).sort({ created_at: -1 }).limit(20_000).lean();
  const ids = products.map((product) => product._id);
  const [variants, categories, tags, brands] = await Promise.all([
    ProductVariant.find({ product: { $in: ids } }).sort({ position: 1 }).lean(),
    Category.find({ type: "product" }).select("name").lean(),
    Tag.find({ type: "product" }).select("name").lean(),
    Brand.find().select("name").lean(),
  ]);
  const files = new Map((await FileModel.find({ _id: { $in: [...products.map((product) => product.featured_image), ...variants.map((variant) => variant.image)].filter(Boolean) } }).select("path").lean()).map((file) => [String(file._id), mediaUrl(file.path)]));
  const names = (rows: Array<{ _id: unknown; name: string }>) => new Map(rows.map((row) => [String(row._id), row.name]));
  const [categoryName, tagName, brandName] = [names(categories), names(tags), names(brands)];
  const base = await getSiteUrl();
  const url = (id: unknown) => (id && files.get(String(id)) ? `${base}${files.get(String(id))}` : "");
  const header = ["No.", "Title", "Slug", "Short Description", "Status", "Type", "Category", "Brand", "Tags", "Variant", "Options", "Price", "Sale Price", "Quantity", "SKU", "Barcode", "Weight (kg)", "Image", "ID"];
  const lines = [header.map(cell).join(",")];
  let number = 0;
  for (const product of products) {
    number++;
    const own = variants.filter((variant) => String(variant.product) === String(product._id));
    for (const variant of own.length ? own : [null]) {
      lines.push(
        [
          number,
          product.name,
          product.slug,
          strip(product.short_description),
          STATUS[product.status] ?? product.status,
          product.type === "variable" ? "Variable" : "Simple",
          product.categories.map((id) => categoryName.get(String(id)) ?? "").filter(Boolean).join("; "),
          product.brand ? (brandName.get(String(product.brand)) ?? "") : "",
          product.tags.map((id) => tagName.get(String(id)) ?? "").filter(Boolean).join("; "),
          variant?.name ?? "",
          variant ? Object.entries((variant.options ?? {}) as Record<string, string>).map(([key, value]) => `${key}: ${value}`).join("; ") : "",
          variant?.price ?? "",
          variant?.sale_price ?? "",
          variant ? (variant.track_stock ? variant.stock : "Unlimited") : "",
          variant?.sku ?? "",
          variant?.barcode ?? "",
          variant?.weight ?? "",
          url(variant?.image) || url(product.featured_image),
          // Last, so files exported before keep their columns; Import matches by it.
          String(product._id),
        ]
          .map((value) => cell(String(value ?? "")))
          .join(","),
      );
    }
  }
  const day = new Date().toISOString().slice(0, 10);
  await logExport({ what: "Products", source: "CSV", fileName: `products-${day}.csv`, actor: { id: admin.id, name: admin.name }, count: products.length, userAgent: request.headers.get("user-agent") ?? "" });
  return new Response(`﻿${lines.join("\r\n")}`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="products-${day}.csv"`, "Cache-Control": "no-store" },
  });
}
