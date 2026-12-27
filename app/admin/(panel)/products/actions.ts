"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import type { RecordActionResult } from "@/lib/cms/record-actions";
import { readAdvancedSeo } from "@/lib/cms/seo-input";
import { readCustomFields } from "@/lib/custom-fields/server";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { getSite } from "@/lib/site";
import { duplicateProduct, saveProduct, type ProductInput } from "@/lib/store/products";
import { setStock, StockError, syncProduct } from "@/lib/store/stock";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Warehouse } from "@/models/Warehouse";

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);
const text = (form: FormData, name: string) => String(form.get(name) ?? "");
const list = (form: FormData, name: string) => form.getAll(name).map(String).filter(Boolean);
const json = <T,>(form: FormData, name: string, fallback: T): T => {
  try {
    return JSON.parse(text(form, name) || "null") ?? fallback;
  } catch {
    return fallback;
  }
};

export async function saveProductAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = text(form, "id");
  const actor = await authorize("Product", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };
  await connectDb();
  const before = isId(id) ? await Product.findOne({ _id: id, deleted_at: null }).select("custom_fields").lean() : null;
  const custom = await readCustomFields("products", form, ((before?.custom_fields ?? {}) as Record<string, unknown>));
  const advanced = readAdvancedSeo(form);
  const variants = json<ProductInput["variants"]>(form, "variants", []).map((variant, index) => ({ ...variant, image: text(form, `variant_image_${index}`) }));
  const input: ProductInput = {
    id,
    name: text(form, "name"),
    slug: text(form, "slug"),
    type: text(form, "type"),
    short_description: text(form, "short_description"),
    description: text(form, "content"),
    status: text(form, "status"),
    published_at: text(form, "published_at"),
    categories: list(form, "categories"),
    tags: list(form, "tags"),
    brand: text(form, "brand"),
    featured_image: text(form, "featured_image"),
    gallery: list(form, "gallery"),
    attributes: json(form, "attributes", []),
    variants,
    taxable: form.get("taxable") === "on",
    tax_rate: text(form, "tax_rate"),
    featured: form.get("featured") === "on",
    hot: form.get("hot") === "on",
    trending: form.get("trending") === "on",
    recommended: form.get("recommended") === "on",
    related_products: list(form, "related_products"),
    requires_shipping: form.get("requires_shipping") === "on",
    is_digital: form.get("is_digital") === "on",
    digital_file: text(form, "digital_file"),
    download_limit: text(form, "download_limit"),
    download_days: text(form, "download_days"),
    expiry_date: text(form, "expiry_date"),
    meta_title: text(form, "meta_title"),
    meta_keywords: text(form, "meta_keywords"),
    meta_description: text(form, "meta_description"),
    advanced: advanced.values,
    custom_fields: custom.values,
    warehouse: text(form, "warehouse"),
  };
  if (Object.keys(custom.errors).length || Object.keys(advanced.errors).length) {
    const fieldErrors = { ...custom.errors, ...advanced.errors };
    return { error: Object.values(fieldErrors)[0], fieldErrors };
  }
  const result = await saveProduct(input, { name: actor.name }, (await getSite())?.timezone ?? "UTC");
  if (!result.ok) return { error: result.error, fieldErrors: result.fieldErrors };
  await logActivity({ module: "Product", action: result.created ? "created" : "updated", actorId: actor.id, actorName: actor.name, targetId: result.id, summary: `${result.created ? "Created" : "Updated"} product "${input.name.trim()}"` });
  revalidatePath("/admin/products");
  redirect(result.created ? `/admin/products?notice=created${result.warning ? "&warning=stock" : ""}` : `/admin/products/${result.id}/edit?notice=updated${result.warning ? "&warning=stock" : ""}`);
}

export async function duplicateProductAction(id: string): Promise<RecordActionResult> {
  const actor = await authorize("Product", "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(id)) return { ok: false, message: "Product not found." };
  const result = await duplicateProduct(id, { name: actor.name });
  if (result.ok) await logActivity({ module: "Product", action: "duplicated", actorId: actor.id, actorName: actor.name, targetId: result.id, summary: result.message });
  revalidatePath("/admin/products");
  return { ok: result.ok, message: result.message };
}

/** Price editing in the list, for simple products (their one variant). */
export async function quickPriceAction(productId: string, price: string, sale: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Product", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(productId)) return { ok: false, message: "Product not found." };
  const mrp = Number(price);
  const salePrice = sale === "" ? null : Number(sale);
  if (!Number.isFinite(mrp) || mrp < 0 || (salePrice !== null && (!Number.isFinite(salePrice) || salePrice < 0))) return { ok: false, message: "Price and Sale Price must be numbers" };
  if (salePrice !== null && salePrice > mrp) return { ok: false, message: "Sale Price cannot be greater than MRP" };
  await connectDb();
  const product = await Product.findOne({ _id: productId, deleted_at: null, type: "simple" }).select("name").lean();
  if (!product) return { ok: false, message: "Only simple products have one price to edit here." };
  await ProductVariant.updateOne({ product: productId, is_default: true }, { $set: { price: Math.round(mrp * 100) / 100, sale_price: salePrice ? Math.round(salePrice * 100) / 100 : null } });
  await syncProduct(productId);
  await logActivity({ module: "Product", action: "updated", actorId: actor.id, actorName: actor.name, targetId: productId, summary: `Changed the price of "${product.name}"` });
  revalidatePath("/admin/products");
  return { ok: true, message: "Price updated." };
}

/** "Manage stock" on the product form: sets a variant's stock in one warehouse. */
export async function setVariantStockAction(variantId: string, warehouseId: string, quantity: number): Promise<{ ok: boolean; message: string; total?: number }> {
  const actor = await authorize("Warehouse", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change stock." };
  if (!isId(variantId) || !isId(warehouseId)) return { ok: false, message: "Not found." };
  try {
    await connectDb();
    if (!(await Warehouse.exists({ _id: warehouseId, deleted_at: null }))) return { ok: false, message: "Warehouse not found." };
    await setStock({ variant: variantId, warehouse: warehouseId, quantity, by: actor.name, note: "Set on the product form" });
    const total = (await ProductVariant.findById(variantId).select("stock").lean())?.stock ?? 0;
    return { ok: true, message: "Stock updated.", total };
  } catch (error) {
    if (error instanceof StockError) return { ok: false, message: error.message };
    throw error;
  }
}
