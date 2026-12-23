"use server";

import { headers } from "next/headers";
import { connectDb } from "@/lib/db";
import { getClientIp } from "@/lib/http/request";
import { regionChildren } from "@/lib/api-v1/regions";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { plainText } from "@/lib/security/sanitize";
import { addToCart, CartError, cartCount, readCart, setCartCoupon, setCartQuantity } from "@/lib/store/cart";
import { currentCustomer } from "@/lib/store/customer-auth";
import { confirmPayment, enabledGateways, ONLINE_GATEWAYS, PaymentError, type OnlineGateway, type PayStart } from "@/lib/store/gateways";
import { markPaid, OrderError, placeOrder, quote, type AddressInput, type Quote } from "@/lib/store/orders";
import { isStore } from "@/lib/store/site";
import { Customer } from "@/models/Customer";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { Wishlist } from "@/models/Wishlist";

type Done = { ok: boolean; message: string };
const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);

async function guard(): Promise<void> {
  if (!(await isStore())) throw new CartError("The store is closed.");
  const ip = getClientIp(await headers());
  const result = await checkRateLimit({ scope: "store", identifier: ip, max: 120, windowMs: 60_000 });
  if (!result.allowed) throw new CartError("Too many requests. Please wait a moment.");
}

const failure = (error: unknown): { ok: false; message: string } => {
  if (error instanceof CartError || error instanceof OrderError || error instanceof PaymentError) return { ok: false, message: error.message };
  throw error;
};

export async function addToCartAction(variant: string, quantity: number): Promise<Done & { count?: number }> {
  try {
    await guard();
    if (!isId(variant)) return { ok: false, message: "Choose an option first." };
    const count = await addToCart(variant, Number(quantity) || 1);
    return { ok: true, message: "Added to your cart.", count };
  } catch (error) {
    return failure(error);
  }
}

export async function setQuantityAction(variant: string, quantity: number): Promise<Done> {
  try {
    await guard();
    if (!isId(variant)) return { ok: false, message: "Not found." };
    await setCartQuantity(variant, Number(quantity));
    return { ok: true, message: Number(quantity) <= 0 ? "Removed from your cart." : "Cart updated." };
  } catch (error) {
    return failure(error);
  }
}

export async function cartCountAction(): Promise<number> {
  return (await isStore()) ? cartCount() : 0;
}

/** Coupon box on the cart page: checks it now, keeps it on the cart for checkout. */
export async function applyCouponAction(code: string): Promise<Done> {
  try {
    await guard();
    const clean = plainText(String(code ?? "")).trim().toUpperCase().slice(0, 50);
    if (!clean) {
      await setCartCoupon("");
      return { ok: true, message: "Coupon removed." };
    }
    const customer = await currentCustomer();
    const totals = await quote({ customerId: customer?.id ?? null, countryId: "", stateId: "", coupon: clean });
    if (!totals.coupon) return { ok: false, message: totals.couponMessage || "This coupon code is not valid." };
    await setCartCoupon(clean);
    return { ok: true, message: `Coupon ${clean} applied: ${totals.coupon.label}.` };
  } catch (error) {
    return failure(error);
  }
}

export async function toggleWishlistAction(product: string): Promise<Done & { saved?: boolean }> {
  const customer = await currentCustomer();
  if (!customer) return { ok: false, message: "Sign in to save products to your wishlist." };
  if (!isId(product)) return { ok: false, message: "Not found." };
  await connectDb();
  if (!(await Product.exists({ _id: product, deleted_at: null }))) return { ok: false, message: "Not found." };
  const list = (await Wishlist.findOne({ customer: customer.id })) ?? new Wishlist({ customer: customer.id, items: [] });
  const has = list.items.some((item) => String(item.product) === product);
  if (has) await Wishlist.updateOne({ _id: list._id }, { $pull: { items: { product } } });
  else {
    list.items.push({ product, added_at: new Date() });
    await list.save();
  }
  return { ok: true, message: has ? "Removed from your wishlist." : "Saved to your wishlist.", saved: !has };
}

export async function regionsAction(parent: string | null): Promise<Array<{ id: string; name: string }>> {
  const rows = await regionChildren(parent && isId(parent) ? parent : null);
  return rows.map((row) => ({ id: row.id, name: row.name }));
}

/** The checkout summary for an address (tax depends on it). */
export async function quoteAction(countryId: string, stateId: string, donation?: unknown): Promise<{ ok: true; quote: Quote } | { ok: false; message: string }> {
  try {
    await guard();
    const customer = await currentCustomer();
    if (!customer) return { ok: false, message: "Please sign in." };
    const cart = await readCart();
    return { ok: true, quote: await quote({ customerId: customer.id, countryId: isId(countryId) ? countryId : "", stateId: isId(stateId) ? stateId : "", coupon: cart.coupon, donation }) };
  } catch (error) {
    return failure(error);
  }
}

export interface PlaceInput {
  addressId: string;
  address: AddressInput;
  saveAddress: boolean;
  notes: string;
  method: string;
  prepayVia: string;
  /** Optional donation added to the total (only when donations are switched on). */
  donation?: number;
}

/** "Place Order". Online payments return where to send the buyer next. */
export async function placeOrderAction(input: PlaceInput): Promise<{ ok: true; number: string; orderId: string; payment: PayStart | null } | { ok: false; message: string }> {
  try {
    await guard();
    const customer = await currentCustomer();
    if (!customer) return { ok: false, message: "Please sign in to place your order." };
    const ip = getClientIp(await headers());
    const limit = await checkRateLimit({ scope: "store-order", identifier: customer.id, max: 10, windowMs: 10 * 60_000 });
    if (!limit.allowed) return { ok: false, message: "Too many orders in a short time. Please wait a few minutes." };
    await connectDb();
    let address: AddressInput;
    const doc = await Customer.findById(customer.id);
    if (!doc) return { ok: false, message: "Please sign in again." };
    const saved = isId(input.addressId) ? doc.addresses.find((row) => String(row._id) === input.addressId) : null;
    if (saved) address = { name: saved.name, phone: saved.phone ?? "", email: customer.email, line1: saved.line1, landmark: saved.landmark ?? "", city: saved.city, pincode: saved.pincode, country_id: saved.country_id ?? "", state_id: saved.state_id ?? "" };
    else {
      const raw = input.address ?? ({} as AddressInput);
      address = {
        name: plainText(String(raw.name ?? "")).slice(0, 120),
        phone: plainText(String(raw.phone ?? "")).slice(0, 30),
        email: customer.email,
        line1: plainText(String(raw.line1 ?? "")).slice(0, 300),
        landmark: plainText(String(raw.landmark ?? "")).slice(0, 200),
        city: plainText(String(raw.city ?? "")).slice(0, 120),
        pincode: plainText(String(raw.pincode ?? "")).slice(0, 20),
        country_id: isId(raw.country_id) ? raw.country_id : "",
        state_id: isId(raw.state_id) ? raw.state_id : "",
      };
      const missing = [!address.name && "name", !address.line1 && "address", !address.city && "city", !address.pincode && "pincode", !address.country_id && "country"].filter(Boolean);
      if (missing.length) return { ok: false, message: `Please fill in your ${missing.join(", ")}.` };
      if (!/^[0-9+\-\s()]{6,20}$/.test(address.phone)) return { ok: false, message: "Please enter a phone number we can call for the delivery." };
    }
    const method = input.method === "cod" || input.method === "wallet" || (ONLINE_GATEWAYS as readonly string[]).includes(input.method) ? (input.method as "cod" | "wallet" | OnlineGateway) : null;
    if (!method) return { ok: false, message: "Choose how to pay." };
    const cart = await readCart();
    const result = await placeOrder({
      customer,
      address,
      coupon: cart.coupon,
      notes: plainText(String(input.notes ?? "")),
      payment: { method, prepayVia: (ONLINE_GATEWAYS as readonly string[]).includes(input.prepayVia) ? (input.prepayVia as OnlineGateway) : undefined },
      ip,
      donation: input.donation,
    });
    // A new address is kept for next time when asked.
    if (!saved && input.saveAddress) {
      const [country, state] = await Promise.all([regionsAction(null), address.country_id ? regionsAction(address.country_id) : Promise.resolve([])]);
      doc.addresses.push({ ...address, country: country.find((row) => row.id === address.country_id)?.name ?? "", state: state.find((row) => row.id === address.state_id)?.name ?? "", type: "both", is_default: doc.addresses.length === 0 });
      await doc.save();
    }
    return { ok: true, number: result.number, orderId: result.orderId, payment: result.payment };
  } catch (error) {
    return failure(error);
  }
}

/** Razorpay's popup hands back a signed result; it is checked with Razorpay before the order is paid. */
export async function verifyRazorpayAction(orderId: string, result: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }): Promise<Done & { number?: string }> {
  try {
    const customer = await currentCustomer();
    if (!customer || !isId(orderId)) return { ok: false, message: "Please sign in." };
    await connectDb();
    const order = await Order.findOne({ _id: orderId, customer: customer.id }).select("number").lean();
    if (!order) return { ok: false, message: "Order not found." };
    const config = (await enabledGateways()).find((gateway) => gateway.id === "razorpay");
    if (!config) return { ok: false, message: "Razorpay is switched off." };
    const check = await confirmPayment("razorpay", config, { ...result, order: orderId });
    if (!check.paid) return { ok: false, message: "The payment could not be confirmed. If money was taken, it will be returned by Razorpay." };
    await markPaid(orderId, "razorpay", check.reference, check.amount);
    return { ok: true, message: "Payment received. Thank you!", number: order.number };
  } catch (error) {
    return failure(error);
  }
}

/** "Pay now" on an order whose online payment failed or was cancelled. */
export async function retryPaymentAction(number: string): Promise<{ ok: true; orderId: string; payment: PayStart } | { ok: false; message: string }> {
  try {
    await guard();
    const customer = await currentCustomer();
    if (!customer) return { ok: false, message: "Please sign in." };
    await connectDb();
    const order = await Order.findOne({ number: String(number), customer: customer.id, deleted_at: null });
    if (!order || order.status !== "pending" || !["pending", "failed"].includes(order.payment_status)) return { ok: false, message: "This order cannot be paid now." };
    const last = order.payments.at(-1);
    const gateway = (last?.gateway ?? order.payment_method) as OnlineGateway;
    const config = (await enabledGateways()).find((item) => item.id === gateway);
    if (!config || !(ONLINE_GATEWAYS as readonly string[]).includes(gateway)) return { ok: false, message: "This payment method is not available any more." };
    const amount = last?.amount ?? order.due;
    const { startPayment } = await import("@/lib/store/gateways");
    const payment = await startPayment(gateway, config, { orderId: String(order._id), number: order.number, amount, currency: order.currency?.code || "INR", email: order.email, name: order.billing?.name ?? customer.name, phone: order.phone });
    order.payments.push({ gateway, reference: payment.reference, amount, status: "initiated", note: "Paid again", at: new Date() });
    order.payment_status = "pending";
    await order.save();
    return { ok: true, orderId: String(order._id), payment };
  } catch (error) {
    return failure(error);
  }
}
