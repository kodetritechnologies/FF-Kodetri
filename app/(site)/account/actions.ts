"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { normalizePhone } from "@/lib/notifications/channels";
import { notify } from "@/lib/notifications";
import { plainText } from "@/lib/security/sanitize";
import { mergeGuestCart } from "@/lib/store/cart";
import { getRegisterFields } from "@/lib/store/register-form";
import { extraFromForm, extraInputName, validateExtra } from "@/lib/store/register-form-def";
import { authMethod, currentCustomer, CustomerAuthError, registerCustomer, requestCode, requestPasswordReset, resetPassword, signInWithPassword, signOutCustomer, signOutOtherSessions, verifyCode } from "@/lib/store/customer-auth";
import { cancelOrder } from "@/lib/store/orders";
import { isStore } from "@/lib/store/site";
import { regionsAction } from "../store-actions";
import { Customer } from "@/models/Customer";
import { Order } from "@/models/Order";

const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();
/** Only pages of this site, never another address. */
const safeNext = (value: unknown) => {
  const next = String(value ?? "");
  return /^\/(?!\/)[\w\-./?=&%]*$/.test(next) && !next.startsWith("/admin") ? next : "/account";
};

async function signedIn(next: string): Promise<never> {
  const customer = await currentCustomer();
  if (customer) await mergeGuestCart(customer.id);
  redirect(next);
}

const failed = (error: unknown): FormState => {
  if (error instanceof CustomerAuthError) return { error: error.message };
  throw error;
};

export async function loginAction(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await isStore())) return { error: "The store is closed." };
  const next = safeNext(form.get("next"));
  const who = text(form, "who").slice(0, 150);
  if (!who) return { fieldErrors: { who: "Please enter your email address or mobile number to continue." } };
  try {
    const method = await authMethod();
    if (method === "email_password") {
      await signInWithPassword(who, String(form.get("password") ?? ""));
    } else {
      const code = text(form, "code");
      if (!code) {
        await requestCode(who);
        return { ok: true, message: "If an account exists, a 6-digit code is on its way. Enter it below." };
      }
      await verifyCode(who, code);
    }
  } catch (error) {
    return failed(error);
  }
  return signedIn(next);
}

export async function registerAction(_prev: FormState, form: FormData): Promise<FormState> {
  if (!(await isStore())) return { error: "The store is closed." };
  const password = String(form.get("password") ?? "");
  if ((await authMethod()) === "email_password" && password !== String(form.get("confirm") ?? "")) return { fieldErrors: { confirm: "Passwords do not match. Please try again." } };
  let next: "signed_in" | "code";
  try {
    const extra = extraFromForm(await getRegisterFields(), form);
    const result = await registerCustomer({ name: plainText(text(form, "name")), email: text(form, "email"), phone: text(form, "phone"), password, marketing: form.get("marketing") === "on", extra });
    next = result.next;
  } catch (error) {
    return failed(error);
  }
  void notify("customer_registration", { subject: `New customer: ${plainText(text(form, "name"))}`, text: `${plainText(text(form, "name"))} (${text(form, "email") || text(form, "phone")}) created an account.`, link: "/admin/customers" }, { inbox: { module: "Customer", icon: "person-plus", href: "/admin/customers" } });
  if (next === "code") redirect(`/account/login?who=${encodeURIComponent(text(form, "email") || text(form, "phone"))}&sent=1&next=${encodeURIComponent(safeNext(form.get("next")))}`);
  return signedIn(safeNext(form.get("next")));
}

export async function forgotAction(_prev: FormState, form: FormData): Promise<FormState> {
  try {
    await requestPasswordReset(text(form, "email").slice(0, 150));
  } catch (error) {
    return failed(error);
  }
  return { ok: true, message: "If an account exists for that email, a link to choose a new password is on its way." };
}

export async function resetAction(_prev: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password") ?? "");
  if (password !== String(form.get("confirm") ?? "")) return { fieldErrors: { confirm: "Passwords do not match. Please try again." } };
  try {
    await resetPassword(text(form, "token"), password);
  } catch (error) {
    return failed(error);
  }
  return signedIn("/account?reset=1");
}

export async function logoutAction(): Promise<void> {
  await signOutCustomer();
  redirect("/");
}

export async function profileAction(_prev: FormState, form: FormData): Promise<FormState> {
  const customer = await currentCustomer();
  if (!customer) return { error: "Please sign in again." };
  const name = plainText(text(form, "name")).slice(0, 120);
  if (!name) return { fieldErrors: { name: "Please enter your name." } };
  const phoneText = text(form, "phone");
  const phone = phoneText ? normalizePhone(phoneText) : "";
  if (phone === null) return { fieldErrors: { phone: "Enter your mobile number with the country code, e.g. +919812345678." } };
  await connectDb();
  if (phone && (await Customer.exists({ phone, _id: { $ne: customer.id }, deleted_at: null }))) return { fieldErrors: { phone: "This mobile number is used by another account." } };
  const doc = await Customer.findById(customer.id);
  if (!doc) return { error: "Please sign in again." };
  doc.name = name;
  doc.phone = phone ?? "";
  const gender = text(form, "gender");
  doc.gender = (["", "male", "female", "other", "prefer_not_to_say"].includes(gender) ? gender : "") as typeof doc.gender;
  const dob = text(form, "date_of_birth");
  doc.date_of_birth = /^\d{4}-\d{2}-\d{2}$/.test(dob) ? dob : "";
  doc.marketing_opt_in = form.get("marketing") === "on";
  // Extra register fields marked "show on profile" (only when the form sent them).
  if (form.get("extra_present") === "1" || form.has("extra_json")) {
    const fields = (await getRegisterFields()).filter((field) => field.show_on_profile);
    const checked = validateExtra(fields, extraFromForm(fields, form));
    if ("error" in checked) return { fieldErrors: { [extraInputName(checked.key)]: checked.error }, error: checked.error };
    const current = (doc.extra && typeof doc.extra === "object" ? doc.extra : {}) as Record<string, unknown>;
    doc.extra = { ...current, ...checked.values };
    doc.markModified("extra");
  }
  const current = String(form.get("current_password") ?? "");
  const password = String(form.get("new_password") ?? "");
  if (password) {
    if (doc.password_hash && !(await verifyPassword(current, doc.password_hash))) return { fieldErrors: { current_password: "Your current password is not correct." } };
    if (password.length < 8) return { fieldErrors: { new_password: "Use a password of at least 8 characters." } };
    doc.password_hash = await hashPassword(password);
  }
  await doc.save();
  if (password) {
    // Other browsers are signed out after a password change; this one stays signed in.
    await signOutOtherSessions(customer.id);
  }
  revalidatePath("/account", "layout");
  return { ok: true, message: "Your details were saved." };
}

export interface AddressForm {
  id?: string;
  name: string;
  phone: string;
  line1: string;
  landmark: string;
  city: string;
  pincode: string;
  country_id: string;
  state_id: string;
  type: string;
  is_default: boolean;
}

export async function saveAddressAction(input: AddressForm): Promise<{ ok: boolean; message: string }> {
  const customer = await currentCustomer();
  if (!customer) return { ok: false, message: "Please sign in again." };
  const clean = (value: unknown, max: number) => plainText(String(value ?? "")).trim().slice(0, max);
  const values = { name: clean(input.name, 120), phone: clean(input.phone, 30), line1: clean(input.line1, 300), landmark: clean(input.landmark, 200), city: clean(input.city, 120), pincode: clean(input.pincode, 20) };
  if (!values.name || !values.line1 || !values.city || !values.pincode) return { ok: false, message: "Please fill in the name, address, city and PIN code." };
  const countries = await regionsAction(null);
  const country = countries.find((row) => row.id === input.country_id);
  if (!country) return { ok: false, message: "Choose your country." };
  const state = input.state_id ? (await regionsAction(country.id)).find((row) => row.id === input.state_id) : undefined;
  await connectDb();
  const doc = await Customer.findById(customer.id);
  if (!doc) return { ok: false, message: "Please sign in again." };
  const row = { ...values, country: country.name, country_id: country.id, state: state?.name ?? "", state_id: state?.id ?? "", type: (["shipping", "billing", "both"].includes(input.type) ? input.type : "both") as "both", is_default: input.is_default === true || doc.addresses.length === 0 };
  const existing = input.id ? doc.addresses.find((item) => String(item._id) === input.id) : null;
  if (input.id && !existing) return { ok: false, message: "Address not found." };
  if (existing) existing.set(row);
  else {
    if (doc.addresses.length >= 20) return { ok: false, message: "You can keep up to 20 addresses." };
    doc.addresses.push(row);
  }
  if (row.is_default) for (const item of doc.addresses) item.is_default = existing ? String(item._id) === String(existing._id) : item === doc.addresses.at(-1);
  await doc.save();
  revalidatePath("/account/addresses");
  return { ok: true, message: "Address saved." };
}

export async function deleteAddressAction(id: string): Promise<{ ok: boolean; message: string }> {
  const customer = await currentCustomer();
  if (!customer) return { ok: false, message: "Please sign in again." };
  await connectDb();
  const doc = await Customer.findById(customer.id);
  const row = doc?.addresses.find((item) => String(item._id) === id);
  if (!doc || !row) return { ok: false, message: "Address not found." };
  const wasDefault = row.is_default;
  row.deleteOne();
  if (wasDefault && doc.addresses[0]) doc.addresses[0].is_default = true;
  await doc.save();
  return { ok: true, message: "Address deleted." };
}

/** A customer may cancel an order that has not been paid or prepared yet. */
export async function cancelMyOrderAction(number: string): Promise<{ ok: boolean; message: string }> {
  const customer = await currentCustomer();
  if (!customer) return { ok: false, message: "Please sign in again." };
  await connectDb();
  const order = await Order.findOne({ number: String(number), customer: customer.id, deleted_at: null }).select("status payment_status").lean();
  if (!order) return { ok: false, message: "Order not found." };
  if (!["pending", "confirmed"].includes(order.status) || ["paid", "partially_paid"].includes(order.payment_status)) return { ok: false, message: "This order can no longer be cancelled here. Please contact the store." };
  const done = await cancelOrder(String(order._id), "Cancelled by the customer", customer.name);
  return done ? { ok: true, message: "Your order was cancelled." } : { ok: false, message: "This order can no longer be cancelled." };
}
