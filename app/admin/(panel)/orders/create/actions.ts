"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { normalizePhone } from "@/lib/notifications/channels";
import { searchFilter } from "@/lib/paginate";
import { plainText } from "@/lib/security/sanitize";
import { getSite } from "@/lib/site";
import { AdminOrderError, createAdminOrder, updateAdminOrder, type AdminAddress, type AdminOrderInput } from "@/lib/store/admin-order";
import { saveProduct } from "@/lib/store/products";
import { effectivePrice, StockError } from "@/lib/store/stock";
import { Customer } from "@/models/Customer";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);

export async function searchCustomersAction(query: string) {
  if (!(await authorize("Order", "create"))) return [];
  await connectDb();
  const text = String(query ?? "").trim().slice(0, 60);
  const rows = await Customer.find({ deleted_at: null, ...(text ? searchFilter(text, ["name", "email", "phone", "company"]) : {}) }).sort({ updated_at: -1 }).limit(15).select("name company email phone addresses").lean();
  return rows.map((row) => ({
    id: String(row._id),
    name: row.name,
    company: row.company ?? "",
    email: row.email ?? "",
    phone: row.phone,
    addresses: row.addresses.map((address) => ({ id: String(address._id), name: address.name, phone: address.phone ?? "", line1: address.line1, landmark: address.landmark ?? "", city: address.city, pincode: address.pincode, country_id: address.country_id ?? "", state_id: address.state_id ?? "", label: `${address.line1}, ${address.city}`, is_default: address.is_default })),
  }));
}

/** "New Customer" on the order screen. */
export async function quickCustomerAction(input: { name: string; email: string; phone: string; company?: string }): Promise<{ ok: true; id: string; name: string; email: string; phone: string; company: string } | { ok: false; message: string }> {
  const actor = await authorize("Customer", "create");
  if (!actor) return { ok: false, message: "You do not have permission to add customers." };
  const name = plainText(String(input?.name ?? "")).trim().slice(0, 120);
  const email = String(input?.email ?? "").trim().toLowerCase().slice(0, 150);
  const phone = String(input?.phone ?? "").trim() ? normalizePhone(String(input.phone)) : "";
  if (!name) return { ok: false, message: "Enter the customer's name." };
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, message: "Enter a valid email address." };
  if (phone === null) return { ok: false, message: "Enter the number with the country code, e.g. +919812345678." };
  if (!email && !phone) return { ok: false, message: "Enter an email address or a mobile number." };
  await connectDb();
  if (email && (await Customer.exists({ email, deleted_at: null }))) return { ok: false, message: "A customer with this email exists already: search for them." };
  const company = plainText(String(input?.company ?? "")).trim().slice(0, 150);
  const doc = await Customer.create({ name, company, email: email || null, phone: phone ?? "", created_by: actor.name });
  await logActivity({ module: "Customer", action: "created", actorId: actor.id, actorName: actor.name, targetId: String(doc._id), summary: `Created customer "${name}" from the order screen` });
  return { ok: true, id: String(doc._id), name, email, phone: phone ?? "", company };
}

export async function searchVariantsAction(query: string) {
  if (!(await authorize("Order", "create"))) return [];
  await connectDb();
  const text = String(query ?? "").trim().slice(0, 60);
  const products = await Product.find({ deleted_at: null, ...(text ? searchFilter(text, ["name"]) : {}) }).limit(20).select("name type").lean();
  const bySku = text ? await ProductVariant.find(searchFilter(text, ["sku", "barcode"])).limit(20).select("product").lean() : [];
  const ids = [...new Set([...products.map((row) => String(row._id)), ...bySku.map((row) => String(row.product))])];
  const all = await Product.find({ _id: { $in: ids }, deleted_at: null }).select("name type").lean();
  const variants = await ProductVariant.find({ product: { $in: ids } }).sort({ position: 1 }).limit(60).lean();
  return variants.map((variant) => {
    const product = all.find((row) => String(row._id) === String(variant.product));
    return { id: String(variant._id), label: product?.type === "variable" ? `${product.name} — ${variant.name}` : (product?.name ?? variant.name), sku: variant.sku, price: effectivePrice(variant), stock: variant.track_stock ? variant.stock : null };
  });
}

const clean = (value: unknown, max: number) => plainText(String(value ?? "")).trim().slice(0, max);
const readAddress = (value: Partial<AdminAddress> | null | undefined): AdminAddress => ({
  name: clean(value?.name, 120),
  company: clean(value?.company, 150),
  phone: clean(value?.phone, 30),
  line1: clean(value?.line1, 300),
  landmark: clean(value?.landmark, 200),
  city: clean(value?.city, 120),
  pincode: clean(value?.pincode, 20),
  country_id: String(value?.country_id ?? ""),
  state_id: String(value?.state_id ?? ""),
});
type FormInput = Omit<AdminOrderInput, "by">;
const readItems = (input: FormInput) =>
  (Array.isArray(input?.items) ? input.items : []).map((item) => ({ variant: isId(item?.variant) ? item.variant : undefined, name: clean(item?.name, 200), price: item?.price === undefined ? undefined : String(item.price), quantity: Number(item?.quantity), taxRate: item?.taxRate === undefined ? undefined : String(item.taxRate) }));
const readWarehouse = (value: unknown) => (value === "none" ? "none" : isId(value) ? value : "");

export async function createOrderAction(input: FormInput): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const actor = await authorize("Order", "create");
  if (!actor) return { ok: false, message: "You do not have permission to create orders." };
  try {
    const result = await createAdminOrder({
      customerId: isId(input?.customerId) ? input.customerId : "",
      address: readAddress(input?.address),
      billing: input?.billing ? readAddress(input.billing) : null,
      items: readItems(input),
      shipping: Number(input?.shipping) || 0,
      discount: Number(input?.discount) || 0,
      method: clean(input?.method, 40) || "cod",
      markPaid: input?.markPaid === true,
      warehouse: readWarehouse(input?.warehouse),
      notes: clean(input?.notes, 1000),
      notifyCustomer: input?.notifyCustomer === true,
      by: actor.name,
    });
    await logActivity({ module: "Order", action: "created", actorId: actor.id, actorName: actor.name, targetId: result.id, summary: `Created order ${result.number}` });
    revalidatePath("/admin/orders");
    return { ok: true, id: result.id };
  } catch (error) {
    if (error instanceof AdminOrderError || error instanceof StockError) return { ok: false, message: error.message };
    throw error;
  }
}

/** "Save Changes" on Edit Order. */
export async function updateOrderAction(orderId: string, input: FormInput): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const actor = await authorize("Order", "update");
  if (!actor) return { ok: false, message: "You do not have permission to edit orders." };
  try {
    const result = await updateAdminOrder(String(orderId ?? ""), {
      address: readAddress(input?.address),
      billing: input?.billing ? readAddress(input.billing) : null,
      items: readItems(input),
      shipping: Number(input?.shipping) || 0,
      discount: Number(input?.discount) || 0,
      method: clean(input?.method, 40) || "cod",
      warehouse: readWarehouse(input?.warehouse),
      notes: clean(input?.notes, 1000),
      by: actor.name,
    });
    await logActivity({ module: "Order", action: "updated", actorId: actor.id, actorName: actor.name, targetId: String(orderId), summary: `Edited order ${result.number}${result.changes.length ? `: ${result.changes.join(", ")}` : ""}` });
    revalidatePath(`/admin/orders/${orderId}`);
    return { ok: true, id: String(orderId) };
  } catch (error) {
    if (error instanceof AdminOrderError || error instanceof StockError) return { ok: false, message: error.message };
    throw error;
  }
}

/** "Add New Product" on the order screen: a simple product in the catalog, ready to add to the order. */
export async function quickProductAction(input: { name: string; price: string; salePrice: string; sku: string; taxable: boolean; requiresShipping: boolean; publish: boolean }): Promise<{ ok: true; variant: { id: string; label: string; sku: string; price: number; stock: number | null } } | { ok: false; message: string }> {
  const actor = await authorize("Product", "create");
  if (!actor) return { ok: false, message: "You do not have permission to add products." };
  const name = clean(input?.name, 200);
  if (!name) return { ok: false, message: "Enter the product name." };
  const result = await saveProduct(
    {
      id: "",
      name,
      slug: "",
      type: "simple",
      short_description: `<p>${name.replace(/[<>&]/g, "")}</p>`,
      description: "",
      status: input?.publish ? "published" : "draft",
      published_at: "",
      categories: [],
      tags: [],
      brand: "",
      featured_image: "",
      gallery: [],
      attributes: [],
      variants: [{ name: "", options: {}, sku: clean(input?.sku, 64), barcode: "", price: String(input?.price ?? ""), sale_price: String(input?.salePrice ?? ""), track: false, quantity: "", weight: "", length: "", width: "", height: "", image: "" }],
      taxable: input?.taxable !== false,
      tax_rate: "",
      featured: false,
      hot: false,
      trending: false,
      recommended: false,
      related_products: [],
      requires_shipping: input?.requiresShipping !== false,
      is_digital: false,
      digital_file: "",
      download_limit: "",
      download_days: "",
      meta_title: "",
      meta_keywords: "",
      meta_description: "",
      advanced: { focus_keyword: "", robots_meta: "index, follow", canonical_url: "", schema_markup: "" },
      warehouse: "",
    },
    { name: actor.name },
    (await getSite())?.timezone ?? "UTC",
  );
  if (!result.ok) return { ok: false, message: result.error ?? Object.values(result.fieldErrors ?? {})[0] ?? "The product could not be saved." };
  await connectDb();
  const variant = await ProductVariant.findOne({ product: result.id }).lean();
  if (!variant) return { ok: false, message: "The product could not be saved." };
  await logActivity({ module: "Product", action: "created", actorId: actor.id, actorName: actor.name, targetId: result.id, summary: `Created product "${name}" from the order screen` });
  return { ok: true, variant: { id: String(variant._id), label: name, sku: variant.sku, price: effectivePrice(variant), stock: variant.track_stock ? variant.stock : null } };
}
