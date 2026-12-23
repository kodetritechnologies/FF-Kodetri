"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { zonedTime } from "@/lib/marketing/schedule";
import { plainText } from "@/lib/security/sanitize";
import { getSite } from "@/lib/site";
import { Category } from "@/models/Category";
import { Customer } from "@/models/Customer";
import { COUPON_TYPES, Coupon } from "@/models/Coupon";
import { Product } from "@/models/Product";

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);
const number = (value: unknown) => {
  const text = String(value ?? "").trim();
  if (!text) return null;
  const parsed = Number(text);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.round(parsed * 100) / 100 : NaN;
};

export async function saveCouponAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  const actor = await authorize("Coupon", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };
  const errors: Record<string, string> = {};
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,50}$/.test(code)) errors.code = "Use 3 to 50 letters, numbers, dashes or underscores (e.g. SAVE20).";
  const type = String(form.get("type") ?? "percentage");
  const value = number(form.get("value"));
  if (!(COUPON_TYPES as readonly string[]).includes(type)) errors.type = "Choose a type.";
  const buyQty = number(form.get("buy_qty"));
  const getQty = number(form.get("get_qty"));
  const getPercent = number(form.get("get_percent"));
  if (type === "buy_x_get_y") {
    if (buyQty === null || Number.isNaN(buyQty) || buyQty < 1 || !Number.isInteger(buyQty) || buyQty > 100) errors.buy_qty = "Enter a whole number from 1 to 100.";
    if (getQty === null || Number.isNaN(getQty) || getQty < 1 || !Number.isInteger(getQty) || getQty > 100) errors.get_qty = "Enter a whole number from 1 to 100.";
    if (getPercent === null || Number.isNaN(getPercent) || getPercent < 1 || getPercent > 100) errors.get_percent = "Enter 1 to 100 (100 = free).";
  } else if (type !== "free_shipping") {
    if (value === null || Number.isNaN(value) || value <= 0) errors.value = "Enter the discount.";
    else if (type === "percentage" && value > 100) errors.value = "A percentage cannot be more than 100.";
  }
  const max = number(form.get("max_discount"));
  const min = number(form.get("min_subtotal"));
  const limit = number(form.get("usage_limit"));
  const perCustomer = number(form.get("per_customer_limit"));
  const priority = Number(String(form.get("priority") ?? "0").trim() || "0");
  if (!Number.isInteger(priority) || priority < -1000 || priority > 1000) errors.priority = "Enter a whole number from -1000 to 1000.";
  for (const [key, entry] of Object.entries({ max_discount: max, min_subtotal: min, usage_limit: limit, per_customer_limit: perCustomer })) if (Number.isNaN(entry)) errors[key] = "Enter a number of 0 or more.";
  const timeZone = (await getSite())?.timezone ?? "UTC";
  const day = (name: string, end: boolean) => {
    const text = String(form.get(name) ?? "");
    if (!text) return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) {
      errors[name] = "Enter a valid date.";
      return null;
    }
    return end ? new Date(zonedTime(text, "23:59", timeZone).getTime() + 59_999) : zonedTime(text, "00:00", timeZone);
  };
  const starts = day("starts_at", false);
  const ends = day("ends_at", true);
  if (starts && ends && ends < starts) errors.ends_at = "The end date must be after the start date.";
  if (Object.keys(errors).length) return { fieldErrors: errors, error: Object.values(errors)[0] };

  await connectDb();
  const existing = id ? (isId(id) ? await Coupon.findOne({ _id: id, deleted_at: null }) : null) : null;
  if (id && !existing) return { error: "Coupon not found." };
  if (await Coupon.exists({ code, ...(existing ? { _id: { $ne: existing._id } } : {}) })) return { fieldErrors: { code: "This code is used by another coupon (maybe in the trash)." } };
  const products = form.getAll("products").map(String).filter(isId);
  const categories = form.getAll("categories").map(String).filter(isId);
  const customers = [...new Set(form.getAll("customers").map(String).filter(isId))].slice(0, 500);
  const doc = existing ?? new Coupon({ created_by: actor.name });
  doc.set({
    code,
    description: plainText(String(form.get("description") ?? "")).slice(0, 300),
    type,
    value: type === "free_shipping" || type === "buy_x_get_y" ? 0 : value,
    max_discount: type === "percentage" || type === "buy_x_get_y" ? max : null,
    buy_qty: type === "buy_x_get_y" ? buyQty : 1,
    get_qty: type === "buy_x_get_y" ? getQty : 1,
    get_percent: type === "buy_x_get_y" ? getPercent : 100,
    auto_apply: form.get("auto_apply") === "on",
    stackable: form.get("stackable") === "on",
    priority,
    customers: (await Customer.find({ _id: { $in: customers }, deleted_at: null }).select("_id").lean()).map((row) => row._id),
    min_subtotal: min ?? 0,
    starts_at: starts,
    ends_at: ends,
    usage_limit: Math.trunc(limit ?? 0),
    per_customer_limit: Math.trunc(perCustomer ?? 0),
    first_order_only: form.get("first_order_only") === "on",
    products: (await Product.find({ _id: { $in: products }, deleted_at: null }).select("_id").lean()).map((row) => row._id),
    categories: (await Category.find({ _id: { $in: categories }, type: "product" }).select("_id").lean()).map((row) => row._id),
    active: form.get("active") === "on",
  });
  await doc.save();
  await logActivity({ module: "Coupon", action: existing ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: String(doc._id), summary: `${existing ? "Updated" : "Created"} coupon ${code}` });
  revalidatePath("/admin/coupons");
  redirect(existing ? `/admin/coupons/${doc._id}/edit?notice=updated` : "/admin/coupons?notice=created");
}

/** "Restrict to customers": customers whose name, email or phone matches. */
export async function searchCouponCustomersAction(term: string): Promise<Array<{ id: string; name: string; email: string }>> {
  const actor = (await authorize("Coupon", "create")) ?? (await authorize("Coupon", "update"));
  if (!actor) return [];
  const text = String(term ?? "").trim().slice(0, 60);
  if (text.length < 2) return [];
  await connectDb();
  const match = { $regex: text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  const rows = await Customer.find({ deleted_at: null, $or: [{ name: match }, { email: match }, { phone: match }] }).select("name email").limit(10).lean();
  return rows.map((row) => ({ id: String(row._id), name: row.name || row.email || "Customer", email: row.email ?? "" }));
}
