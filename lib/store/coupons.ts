import "server-only";
import { connectDb } from "@/lib/db";
import { Coupon } from "@/models/Coupon";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import type { CartLine } from "./cart";

export type CouponResult = { ok: true; code: string; discount: number; freeShipping: boolean; label: string; stackable: boolean } | { ok: false; message: string };
type CouponRow = NonNullable<Awaited<ReturnType<typeof findCoupon>>>;

const findCoupon = (code: string) => Coupon.findOne({ code, deleted_at: null }).lean();
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Orders that used this code (orders keep every code of the order, joined with ", "). */
export const usedCode = (code: string) => ({ $regex: `(^|, )${escape(code)}(,|$)` });

const round = (value: number) => Math.round(value * 100) / 100;

/** Checks a code against the cart and says how much it takes off. */
export async function evaluateCoupon(code: string, lines: CartLine[], customerId: string | null): Promise<CouponResult> {
  const clean = code.trim().toUpperCase();
  if (!clean) return { ok: false, message: "Enter a coupon code." };
  await connectDb();
  return checkCoupon(await findCoupon(clean), clean, lines, customerId);
}

async function checkCoupon(coupon: CouponRow | null, clean: string, lines: CartLine[], customerId: string | null): Promise<CouponResult> {
  const now = new Date();
  if (!coupon || !coupon.active) return { ok: false, message: "This coupon code is not valid." };
  if (coupon.starts_at && coupon.starts_at > now) return { ok: false, message: "This coupon is not active yet." };
  if (coupon.ends_at && coupon.ends_at < now) return { ok: false, message: "This coupon has expired." };
  if (coupon.usage_limit > 0 && coupon.used_count >= coupon.usage_limit) return { ok: false, message: "This coupon has been fully used." };
  if (coupon.customers?.length && (!customerId || !coupon.customers.some((id) => String(id) === customerId))) return { ok: false, message: "This coupon is not available for your account." };
  if ((coupon.per_customer_limit > 0 || coupon.first_order_only) && !customerId) return { ok: false, message: "Sign in to use this coupon." };
  if (customerId) {
    const counted = { customer: customerId, status: { $nin: ["cancelled" as const] }, deleted_at: null };
    if (coupon.first_order_only && (await Order.exists(counted))) return { ok: false, message: "This coupon is only for your first order." };
    if (coupon.per_customer_limit > 0 && (await Order.countDocuments({ ...counted, coupon: usedCode(clean) })) >= coupon.per_customer_limit) return { ok: false, message: "You have already used this coupon." };
  }
  // Which lines count: all, or only the chosen products and categories.
  let eligible = lines;
  if (coupon.products?.length || coupon.categories?.length) {
    const products = await Product.find({ _id: { $in: lines.map((line) => line.product) } }).select("categories").lean();
    const ok = new Set(
      products
        .filter((product) => coupon.products.some((id) => String(id) === String(product._id)) || product.categories.some((category) => coupon.categories.some((id) => String(id) === String(category))))
        .map((product) => String(product._id)),
    );
    eligible = lines.filter((line) => ok.has(line.product));
    if (!eligible.length) return { ok: false, message: "This coupon does not apply to the products in your cart." };
  }
  const base = round(eligible.reduce((sum, line) => sum + line.total, 0));
  const subtotal = round(lines.reduce((sum, line) => sum + line.total, 0));
  if (coupon.min_subtotal > 0 && subtotal < coupon.min_subtotal) return { ok: false, message: `Spend at least ${coupon.min_subtotal} to use this coupon.` };
  const stackable = coupon.stackable === true;
  if (coupon.type === "free_shipping") return { ok: true, code: clean, discount: 0, freeShipping: true, label: "Free shipping", stackable };
  if (coupon.type === "buy_x_get_y") {
    // Every (buy + get) items, the cheapest "get" of them are free or reduced.
    const buy = Math.max(1, coupon.buy_qty ?? 1);
    const get = Math.max(1, coupon.get_qty ?? 1);
    const percent = Math.min(100, Math.max(1, coupon.get_percent ?? 100));
    const units = eligible.flatMap((line) => Array.from({ length: line.quantity }, () => line.total / Math.max(1, line.quantity))).sort((a, b) => a - b);
    const free = Math.floor(units.length / (buy + get)) * get;
    if (!free) return { ok: false, message: `Add ${buy + get - (units.length % (buy + get))} more eligible item(s) to use this coupon (buy ${buy}, get ${get}).` };
    let discount = units.slice(0, free).reduce((sum, price) => sum + (price * percent) / 100, 0);
    if (coupon.max_discount) discount = Math.min(discount, coupon.max_discount);
    discount = round(Math.min(discount, base));
    return { ok: true, code: clean, discount, freeShipping: false, label: `Buy ${buy} get ${get}${percent === 100 ? " free" : ` at ${percent}% off`}`, stackable };
  }
  let discount = coupon.type === "percentage" ? (base * Math.min(100, coupon.value)) / 100 : coupon.value;
  if (coupon.type === "percentage" && coupon.max_discount) discount = Math.min(discount, coupon.max_discount);
  discount = round(Math.min(discount, base));
  return { ok: true, code: clean, discount, freeShipping: false, label: coupon.type === "percentage" ? `${coupon.value}% off` : `${discount} off`, stackable };
}

export interface AppliedCoupons {
  /** The typed coupon, when it applies. */
  typed: Extract<CouponResult, { ok: true }> | null;
  /** Why the typed code does not apply. */
  message: string;
  /** Coupons applied by themselves (Auto apply). */
  automatic: Array<Extract<CouponResult, { ok: true }>>;
  discount: number;
  freeShipping: boolean;
}

/**
 * The coupons of a cart: the typed code first, then automatic coupons by priority. Two coupons
 * go together only when both are stackable; the discount never exceeds the subtotal.
 */
export async function applyCoupons(typedCode: string, lines: CartLine[], customerId: string | null): Promise<AppliedCoupons> {
  await connectDb();
  const result: AppliedCoupons = { typed: null, message: "", automatic: [], discount: 0, freeShipping: false };
  if (!lines.length) return result;
  const chosen: Array<Extract<CouponResult, { ok: true }>> = [];
  const fits = (candidate: { stackable: boolean }) => chosen.length === 0 || (candidate.stackable && chosen.every((item) => item.stackable));
  if (typedCode.trim()) {
    const typed = await evaluateCoupon(typedCode, lines, customerId);
    if (typed.ok) {
      result.typed = typed;
      chosen.push(typed);
    } else result.message = typed.message;
  }
  const now = new Date();
  const automatic = await Coupon.find({ auto_apply: true, active: true, deleted_at: null, $and: [{ $or: [{ starts_at: null }, { starts_at: { $lte: now } }] }, { $or: [{ ends_at: null }, { ends_at: { $gte: now } }] }] })
    .sort({ priority: -1, created_at: 1 })
    .limit(20)
    .lean();
  for (const coupon of automatic) {
    if (chosen.some((item) => item.code === coupon.code)) continue;
    if (!fits({ stackable: coupon.stackable === true })) continue;
    const checked = await checkCoupon(coupon, coupon.code, lines, customerId);
    if (checked.ok && fits(checked)) {
      result.automatic.push(checked);
      chosen.push(checked);
    }
  }
  const subtotal = round(lines.reduce((sum, line) => sum + line.total, 0));
  let left = subtotal;
  for (const item of chosen) {
    item.discount = round(Math.min(item.discount, left));
    left = round(left - item.discount);
  }
  result.discount = round(subtotal - left);
  result.freeShipping = chosen.some((item) => item.freeShipping);
  return result;
}

/** Counts one use; refuses when the last use was taken by someone else just now. */
export async function claimCouponUse(code: string): Promise<boolean> {
  const coupon = await Coupon.findOne({ code, deleted_at: null }).select("usage_limit").lean();
  if (!coupon) return false;
  const filter: Record<string, unknown> = { _id: coupon._id };
  if (coupon.usage_limit > 0) filter.used_count = { $lt: coupon.usage_limit };
  const result = await Coupon.updateOne(filter, { $inc: { used_count: 1 } });
  return result.modifiedCount === 1;
}

/** Gives back one use of each code ("A, B" for an order with two coupons). */
export async function releaseCouponUse(codes: string): Promise<void> {
  for (const code of codes.split(",").map((item) => item.trim()).filter(Boolean)) await Coupon.updateOne({ code, used_count: { $gt: 0 } }, { $inc: { used_count: -1 } });
}
