"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { plainText } from "@/lib/security/sanitize";
import { adjustStock, StockError, type StockAction } from "@/lib/store/stock";
import { Inventory } from "@/models/Inventory";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Region } from "@/models/Region";
import { WAREHOUSE_STATUSES, Warehouse } from "@/models/Warehouse";

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);
const text = (form: FormData, name: string, max = 200) => plainText(String(form.get(name) ?? "")).trim().slice(0, max);

/** Country → states → cities for the address selects. */
export async function regionOptionsAction(parent: string | null): Promise<Array<{ id: string; name: string }>> {
  if (!(await authorize("Warehouse", "view"))) return [];
  await connectDb();
  const rows = await Region.find(parent && isId(parent) ? { parent, is_active: true } : { type: "country", is_active: true }).select("name").sort({ name: 1 }).limit(500).lean();
  return rows.map((row) => ({ id: String(row._id), name: row.name }));
}

export async function saveWarehouseAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  const actor = await authorize("Warehouse", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };
  const errors: Record<string, string> = {};
  const name = text(form, "name", 150);
  if (!name) errors.name = "Warehouse name is required";
  const address = text(form, "address", 300);
  if (!address) errors.address = "Street Address is required";
  const [country, state, city] = ["country", "state", "city"].map((key) => String(form.get(key) ?? ""));
  if (!isId(country)) errors.country = "Select a country";
  const pincode = text(form, "pincode", 20);
  if (!pincode) errors.pincode = "Pincode is required";
  const phone = text(form, "phone", 30);
  if (!phone) errors.phone = "Phone Number is required";
  else if (!/^[0-9+\-\s()]{5,30}$/.test(phone)) errors.phone = "Enter a valid phone number";
  const email = text(form, "email", 150);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address";
  const coordinate = (key: string, limit: number) => {
    const raw = String(form.get(key) ?? "").trim();
    if (!raw) return null;
    const value = Number(raw);
    if (!Number.isFinite(value) || Math.abs(value) > limit) {
      errors[key] = key === "latitude" ? "Latitude must be between -90 and 90" : "Longitude must be between -180 and 180";
      return null;
    }
    return value;
  };
  const latitude = coordinate("latitude", 90);
  const longitude = coordinate("longitude", 180);
  const status = String(form.get("status") ?? "active");
  if (Object.keys(errors).length) return { fieldErrors: errors, error: Object.values(errors)[0] };

  await connectDb();
  const existing = id ? (isId(id) ? await Warehouse.findOne({ _id: id, deleted_at: null }) : null) : null;
  if (id && !existing) return { error: "Warehouse not found." };
  // The state must belong to the country, and the city to the state.
  const stateOk = isId(state) && (await Region.exists({ _id: state, parent: country }));
  const cityOk = stateOk && isId(city) && (await Region.exists({ _id: city, parent: state }));
  const doc = existing ?? new Warehouse();
  const isDefault = form.get("is_default") === "on" || !(await Warehouse.exists({ deleted_at: null }));
  doc.set({
    name,
    status: (WAREHOUSE_STATUSES as readonly string[]).includes(status) ? status : "active",
    description: text(form, "description", 1000),
    phone,
    email,
    emergency_contact: text(form, "emergency_contact", 30),
    address,
    country,
    state: stateOk ? state : null,
    city: cityOk ? city : null,
    pincode,
    latitude,
    longitude,
    is_default: isDefault,
  });
  await doc.save();
  // One default warehouse.
  if (isDefault) await Warehouse.updateMany({ _id: { $ne: doc._id } }, { $set: { is_default: false } });
  await logActivity({ module: "Warehouse", action: existing ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: String(doc._id), summary: `${existing ? "Updated" : "Created"} warehouse "${name}"` });
  revalidatePath("/admin/warehouses");
  redirect(`/admin/warehouses/${doc._id}/edit?notice=${existing ? "updated" : "created"}`);
}

const ACTIONS: StockAction[] = ["adjustment", "restock", "return"];

/** "Adjust Stock Level": + or − for one variant in one warehouse, with a reason. */
export async function adjustStockAction(input: { warehouse: string; variant: string; change: number; action: string; note: string }): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Warehouse", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change stock." };
  if (!isId(input?.warehouse) || !isId(input?.variant)) return { ok: false, message: "Choose a product." };
  try {
    const resulting = await adjustStock({
      warehouse: input.warehouse,
      variant: input.variant,
      change: Number(input.change),
      action: ACTIONS.includes(input.action as StockAction) ? (input.action as StockAction) : "adjustment",
      note: plainText(String(input.note ?? "")),
      by: actor.name,
    });
    revalidatePath(`/admin/warehouses/${input.warehouse}`);
    return { ok: true, message: `Stock updated: ${resulting} now.` };
  } catch (error) {
    if (error instanceof StockError) return { ok: false, message: error.message };
    throw error;
  }
}

/** "Assign Products": search for variants this warehouse does not stock yet. */
export async function unassignedVariantsAction(warehouse: string, query: string): Promise<Array<{ id: string; label: string; sku: string }>> {
  if (!(await authorize("Warehouse", "view")) || !isId(warehouse)) return [];
  await connectDb();
  const assigned = (await Inventory.find({ warehouse }).select("variant").lean()).map((row) => row.variant);
  const pattern = String(query ?? "").trim().slice(0, 50).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const products = await Product.find({ deleted_at: null, ...(pattern ? { name: { $regex: pattern, $options: "i" } } : {}) }).select("name").limit(100).lean();
  const bySku = pattern ? await ProductVariant.find({ sku: { $regex: pattern, $options: "i" } }).select("product").limit(50).lean() : [];
  const productIds = [...new Set([...products.map((row) => String(row._id)), ...bySku.map((row) => String(row.product))])];
  const names = new Map((await Product.find({ _id: { $in: productIds }, deleted_at: null }).select("name").lean()).map((row) => [String(row._id), row.name]));
  const variants = await ProductVariant.find({ product: { $in: [...names.keys()] }, _id: { $nin: assigned }, track_stock: true }).select("product name sku is_default").limit(20).lean();
  return variants.map((variant) => {
    const productName = names.get(String(variant.product)) ?? "";
    return { id: String(variant._id), label: variant.is_default && variant.name === productName ? productName : `${productName} — ${variant.name}`, sku: variant.sku };
  });
}

export async function assignVariantsAction(warehouse: string, variants: string[]): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Warehouse", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change stock." };
  if (!isId(warehouse)) return { ok: false, message: "Warehouse not found." };
  await connectDb();
  if (!(await Warehouse.exists({ _id: warehouse, deleted_at: null }))) return { ok: false, message: "Warehouse not found." };
  const rows = await ProductVariant.find({ _id: { $in: (variants ?? []).filter(isId).slice(0, 100) } }).select("product").lean();
  let added = 0;
  for (const row of rows) {
    const result = await Inventory.updateOne({ variant: row._id, warehouse }, { $setOnInsert: { product: row.product, quantity: 0 } }, { upsert: true });
    added += result.upsertedCount;
  }
  await logActivity({ module: "Warehouse", action: "updated", actorId: actor.id, actorName: actor.name, targetId: warehouse, summary: `Assigned ${added} product(s) to a warehouse` });
  revalidatePath(`/admin/warehouses/${warehouse}`);
  return { ok: true, message: `${added} product(s) assigned.` };
}
