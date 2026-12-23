"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { hashPassword } from "@/lib/auth/password";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { normalizePhone } from "@/lib/notifications/channels";
import { plainText } from "@/lib/security/sanitize";
import { Customer } from "@/models/Customer";
import { Cart } from "@/models/Cart";
import { CustomerSession } from "@/models/CustomerSession";
import { PageView } from "@/models/PageView";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Region } from "@/models/Region";
import { Wishlist } from "@/models/Wishlist";

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);
const text = (form: FormData, name: string, max = 150) => plainText(String(form.get(name) ?? "")).trim().slice(0, max);

export async function saveCustomerAction(_prev: FormState, form: FormData): Promise<FormState> {
  const id = String(form.get("id") ?? "");
  const actor = await authorize("Customer", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };
  const errors: Record<string, string> = {};
  const name = text(form, "name", 120);
  if (!name) errors.name = "Name is required";
  const email = text(form, "email").toLowerCase();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Enter a valid email address";
  const phoneText = text(form, "phone", 30);
  const phone = phoneText ? normalizePhone(phoneText) : "";
  if (phone === null) errors.phone = "Enter the number with the country code, e.g. +919812345678";
  if (!email && !phone) errors.email = "Enter an email address or a mobile number";
  const password = String(form.get("password") ?? "");
  if (password && password.length < 8) errors.password = "Use at least 8 characters";
  if (password && password !== String(form.get("confirm") ?? "")) errors.confirm = "The passwords do not match";
  if (Object.keys(errors).length) return { fieldErrors: errors, error: Object.values(errors)[0] };

  await connectDb();
  const existing = id ? (isId(id) ? await Customer.findOne({ _id: id, deleted_at: null }) : null) : null;
  if (id && !existing) return { error: "Customer not found." };
  const others = existing ? { _id: { $ne: existing._id } } : {};
  if (email && (await Customer.exists({ ...others, email, deleted_at: null }))) return { fieldErrors: { email: "Another customer uses this email" } };
  if (phone && (await Customer.exists({ ...others, phone, deleted_at: null }))) return { fieldErrors: { phone: "Another customer uses this number" } };
  const status = String(form.get("status") ?? "active");
  const gender = String(form.get("gender") ?? "");
  const dob = String(form.get("date_of_birth") ?? "");
  const doc = existing ?? new Customer({ created_by: actor.name });
  doc.set({
    name,
    email: email || null,
    phone: phone ?? "",
    status: ["active", "inactive", "blocked"].includes(status) ? status : "active",
    gender: ["", "male", "female", "other", "prefer_not_to_say"].includes(gender) ? gender : "",
    date_of_birth: /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob : "",
    marketing_opt_in: form.get("marketing") === "on",
  });
  if (password) doc.password_hash = await hashPassword(password);
  await doc.save();
  // A blocked or deactivated customer is signed out at once; so is everyone after a new password.
  if (doc.status !== "active" || password) await CustomerSession.deleteMany({ customer: doc._id });
  await logActivity({ module: "Customer", action: existing ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: String(doc._id), summary: `${existing ? "Updated" : "Created"} customer "${name}"` });
  revalidatePath("/admin/customers");
  redirect(`/admin/customers/${doc._id}?notice=${existing ? "updated" : "created"}`);
}

export async function deleteCustomerAddressAction(customerId: string, addressId: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Customer", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(customerId) || !isId(addressId)) return { ok: false, message: "Not found." };
  await connectDb();
  const result = await Customer.updateOne({ _id: customerId }, { $pull: { addresses: { _id: addressId } } });
  revalidatePath(`/admin/customers/${customerId}`);
  return result.modifiedCount ? { ok: true, message: "Address deleted." } : { ok: false, message: "Not found." };
}

export async function signOutCustomerAction(customerId: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Customer", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(customerId)) return { ok: false, message: "Not found." };
  await connectDb();
  const { deletedCount } = await CustomerSession.deleteMany({ customer: customerId });
  await logActivity({ module: "Customer", action: "updated", actorId: actor.id, actorName: actor.name, targetId: customerId, summary: `Signed a customer out of ${deletedCount} browser(s)` });
  return { ok: true, message: `Signed out of ${deletedCount} browser(s).` };
}

type Result = { ok: boolean; message: string };

/** Customer → Address Book → Add / Edit: an address saved for the customer. */
export async function saveCustomerAddressAction(customerId: string, input: { id?: string; name: string; phone: string; line1: string; landmark: string; city: string; pincode: string; country_id: string; state_id: string; type: string; is_default: boolean }): Promise<Result> {
  const actor = await authorize("Customer", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(customerId)) return { ok: false, message: "Customer not found." };
  const clean = (value: unknown, max: number) => plainText(String(value ?? "")).trim().slice(0, max);
  const values = { name: clean(input?.name, 120), phone: clean(input?.phone, 30), line1: clean(input?.line1, 300), landmark: clean(input?.landmark, 200), city: clean(input?.city, 120), pincode: clean(input?.pincode, 20) };
  if (!values.name || !values.line1 || !values.city || !values.pincode) return { ok: false, message: "Fill in the name, address, city and PIN code." };
  await connectDb();
  const country = isId(input?.country_id) ? await Region.findById(input.country_id).select("name parent").lean() : null;
  if (!country) return { ok: false, message: "Choose the country." };
  const state = isId(input?.state_id) ? await Region.findOne({ _id: input.state_id, parent: country._id }).select("name").lean() : null;
  const doc = await Customer.findOne({ _id: customerId, deleted_at: null });
  if (!doc) return { ok: false, message: "Customer not found." };
  const row = { ...values, country: country.name, country_id: String(country._id), state: state?.name ?? "", state_id: state ? String(state._id) : "", type: (["shipping", "billing", "both"].includes(input?.type) ? input.type : "both") as "both", is_default: input?.is_default === true || doc.addresses.length === 0 };
  const existing = input?.id ? doc.addresses.find((item) => String(item._id) === input.id) : null;
  if (input?.id && !existing) return { ok: false, message: "Address not found." };
  if (existing) existing.set(row);
  else {
    if (doc.addresses.length >= 20) return { ok: false, message: "A customer can keep up to 20 addresses." };
    doc.addresses.push(row);
  }
  const chosen = existing ?? doc.addresses.at(-1)!;
  if (row.is_default) for (const item of doc.addresses) item.is_default = item === chosen;
  await doc.save();
  await logActivity({ module: "Customer", action: "updated", actorId: actor.id, actorName: actor.name, targetId: customerId, summary: `${existing ? "Edited" : "Added"} an address of ${doc.name}` });
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, message: existing ? "Address updated." : "Address added." };
}

/** Customer → Address Book → "Set as default". */
export async function setDefaultAddressAction(customerId: string, addressId: string): Promise<Result> {
  const actor = await authorize("Customer", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(customerId) || !isId(addressId)) return { ok: false, message: "Not found." };
  await connectDb();
  const doc = await Customer.findOne({ _id: customerId, deleted_at: null });
  if (!doc?.addresses.some((item) => String(item._id) === addressId)) return { ok: false, message: "Address not found." };
  for (const item of doc.addresses) item.is_default = String(item._id) === addressId;
  await doc.save();
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, message: "Default address changed." };
}

/** Customer → Cart: change a line's quantity (0 removes it). Stock is checked like on the website. */
export async function setCustomerCartItemAction(customerId: string, variantId: string, quantity: number): Promise<Result> {
  const actor = await authorize("Customer", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(customerId) || !isId(variantId)) return { ok: false, message: "Not found." };
  const qty = Math.trunc(Number(quantity));
  if (!Number.isFinite(qty) || qty < 0 || qty > 999) return { ok: false, message: "Enter a quantity from 0 to 999." };
  await connectDb();
  const cart = await Cart.findOne({ customer: customerId });
  const line = cart?.items.find((item) => String(item.variant) === variantId);
  if (!cart || !line) return { ok: false, message: "This item is not in the cart." };
  if (qty === 0) cart.items.pull(line);
  else {
    const variant = await ProductVariant.findById(variantId).select("track_stock stock").lean();
    if (variant?.track_stock && qty > (variant.stock ?? 0)) return { ok: false, message: `Only ${variant.stock ?? 0} in stock.` };
    line.quantity = qty;
  }
  await cart.save();
  await logActivity({ module: "Customer", action: "updated", actorId: actor.id, actorName: actor.name, targetId: customerId, summary: qty ? `Changed a cart quantity to ${qty}` : "Removed an item from the customer's cart" });
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, message: qty ? "Quantity changed." : "Item removed from the cart." };
}

/** Customer → Wishlist: remove a product, or move it to the cart (its first variant in stock). */
export async function customerWishlistAction(customerId: string, productId: string, action: "remove" | "to_cart"): Promise<Result> {
  const actor = await authorize("Customer", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(customerId) || !isId(productId)) return { ok: false, message: "Not found." };
  await connectDb();
  const wishlist = await Wishlist.findOne({ customer: customerId });
  const item = wishlist?.items.find((row) => String(row.product) === productId);
  if (!wishlist || !item) return { ok: false, message: "This product is not in the wishlist." };
  if (action === "to_cart") {
    const product = await Product.findOne({ _id: productId, deleted_at: null, status: "published" }).select("_id").lean();
    if (!product) return { ok: false, message: "This product is not on sale now." };
    const variants = await ProductVariant.find({ product: productId }).sort({ position: 1 }).select("track_stock stock").lean();
    const variant = variants.find((row) => !row.track_stock || (row.stock ?? 0) > 0);
    if (!variant) return { ok: false, message: "This product is out of stock." };
    const cart = (await Cart.findOne({ customer: customerId })) ?? new Cart({ customer: customerId, items: [] });
    const line = cart.items.find((row) => String(row.variant) === String(variant._id));
    if (line) line.quantity += 1;
    else cart.items.push({ product: productId, variant: variant._id, quantity: 1 });
    await cart.save();
  }
  wishlist.items.pull(item);
  await wishlist.save();
  await logActivity({ module: "Customer", action: "updated", actorId: actor.id, actorName: actor.name, targetId: customerId, summary: action === "to_cart" ? "Moved a wishlist product to the customer's cart" : "Removed a product from the customer's wishlist" });
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, message: action === "to_cart" ? "Moved to the cart." : "Removed from the wishlist." };
}

/** Customer → Viewed Pages → "Clear". */
export async function clearViewedPagesAction(customerId: string): Promise<Result> {
  const actor = await authorize("Customer", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(customerId)) return { ok: false, message: "Not found." };
  await connectDb();
  const { modifiedCount } = await PageView.updateMany({ customer: customerId }, { $set: { customer: null } });
  revalidatePath(`/admin/customers/${customerId}`);
  return { ok: true, message: `${modifiedCount} page view(s) cleared.` };
}
