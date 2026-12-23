import "server-only";
import { createLogger } from "@/lib/logger";
import { connectDb } from "@/lib/db";
import { apiIdentity } from "@/lib/store/api-identity";
import { whatsappCustomer } from "@/lib/notifications/customer-whatsapp";
import { sendMail } from "@/lib/mail";
import { notify } from "@/lib/notifications";
import { getSite, getSiteUrl } from "@/lib/site";
import { getWebsiteSettings } from "@/lib/website-settings";
import { Counter } from "@/models/Counter";
import { Customer } from "@/models/Customer";
import { Inventory } from "@/models/Inventory";
import { Order, type OrderStatus } from "@/models/Order";
import { Region } from "@/models/Region";
import { Warehouse } from "@/models/Warehouse";
import { clearCart, readCart, shippingFor, storeTaxRate, type CartLine } from "./cart";
import { MAX_DONATION } from "./donation-def";
import { stampDownloadExpiry } from "./downloads";
import { applyCoupons, claimCouponUse, releaseCouponUse } from "./coupons";
import { enabledGateways, ONLINE_GATEWAYS, startPayment, type OnlineGateway, type PayStart } from "./gateways";
import { adjustStock, StockError } from "./stock";
import { moveWallet, walletBalance, WalletError } from "./wallet";

const logger = createLogger("orders");
const round = (value: number) => Math.round(value * 100) / 100;

export class OrderError extends Error {}

/**
 * The donation to add to an order: 0 when donations are switched off (Website Setting → Donations)
 * or none was given. Throws OrderError for an amount that is not a positive number up to MAX_DONATION.
 */
export async function cleanDonation(value: unknown): Promise<number> {
  if (value === undefined || value === null || value === "" || value === 0 || value === "0") return 0;
  const settings = await getWebsiteSettings();
  if (!settings.donations?.allow_donation) return 0;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) throw new OrderError("Enter a valid donation amount.");
  if (amount > MAX_DONATION) throw new OrderError(`The donation can be up to ${MAX_DONATION.toLocaleString("en-IN")}.`);
  return round(amount);
}

// ---- order numbers ------------------------------------------------------------------------

/** The next order number in the store's format (Website Setting → Order_No Format). */
export async function nextOrderNumber(): Promise<string> {
  const settings = await getWebsiteSettings();
  const format = settings.order_format?.order_no_format || "YYMMDD0001";
  const prefix = (settings.order_format?.order_custom_prefix ?? "").replace(/[^\w-]/g, "").slice(0, 10).toUpperCase();
  const site = await getSite();
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: site?.timezone ?? "UTC", year: "2-digit", month: "2-digit", day: "2-digit" }).formatToParts(new Date()).map((part) => [part.type, part.value]));
  const period = format === "YYMMDD0001" ? `${parts.year}${parts.month}${parts.day}` : format === "YYMM0001" ? `${parts.year}${parts.month}` : format === "YY0001" ? parts.year : "";
  // Raised atomically: two orders at the same moment never get the same number.
  const counter = await Counter.findOneAndUpdate({ key: `order:${prefix}:${period}` }, { $inc: { value: 1 } }, { upsert: true, returnDocument: "after" }).lean();
  const number = `${period}${String(counter?.value ?? 1).padStart(4, "0")}`;
  return prefix ? `${prefix}-${number}` : number;
}

// ---- totals -------------------------------------------------------------------------------

export interface AddressInput {
  name: string;
  phone: string;
  email: string;
  line1: string;
  landmark: string;
  city: string;
  pincode: string;
  country_id: string;
  state_id: string;
}

export interface QuoteLine extends CartLine {
  taxRateUsed: number;
  taxAmount: number;
}

export interface Quote {
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  /** The typed coupon, when it applies. */
  coupon: { code: string; label: string } | null;
  couponMessage: string;
  /** Offers applied by themselves (coupons set to Auto apply). */
  autoCoupons: Array<{ code: string; label: string; discount: number }>;
  /** Every coupon used, with its share of the discount. */
  couponLines: Array<{ code: string; discount: number }>;
  shipping: number;
  freeShipping: boolean;
  tax: number;
  taxName: string;
  /** Donation added by the buyer (0 when none or switched off). */
  donation: number;
  /** Whether checkout offers "Add a donation". */
  donationsEnabled: boolean;
  total: number;
  needsShipping: boolean;
  notices: string[];
  currency: { code: string; symbol: string };
}

/** Works out the order from the cart: discount, shipping and tax, always on the server. */
export async function quote(input: { customerId: string | null; countryId: string; stateId: string; coupon: string; donation?: unknown }): Promise<Quote> {
  const donation = await cleanDonation(input.donation);
  const donationsEnabled = (await getWebsiteSettings()).donations?.allow_donation === true;
  const cart = await readCart();
  const lines = cart.lines;
  const subtotal = cart.subtotal;
  const applied = await applyCoupons(input.coupon ?? "", lines, input.customerId);
  const discount = applied.discount;
  const freeShipping = applied.freeShipping;
  const coupon: Quote["coupon"] = applied.typed ? { code: applied.typed.code, label: applied.typed.label } : null;
  const couponMessage = applied.message;
  const autoCoupons = applied.automatic.map((item) => ({ code: item.code, label: item.label, discount: item.discount }));
  const couponLines = [...(applied.typed ? [applied.typed] : []), ...applied.automatic].map((item) => ({ code: item.code, discount: item.discount }));
  const needsShipping = lines.some((line) => line.requiresShipping);
  const shipping = freeShipping ? 0 : await shippingFor(subtotal - discount, needsShipping);
  const store = await storeTaxRate(input.countryId, input.stateId);
  // The discount is shared out over the lines, so each line is taxed on what is really paid.
  let tax = 0;
  const quoted: QuoteLine[] = lines.map((line) => {
    const share = subtotal > 0 ? (line.total / subtotal) * discount : 0;
    const rate = line.taxable ? (line.taxRate ?? store.rate) : 0;
    const amount = round(((line.total - share) * rate) / 100);
    tax += amount;
    return { ...line, taxRateUsed: rate, taxAmount: amount };
  });
  tax = round(tax);
  return {
    lines: quoted,
    subtotal,
    discount,
    coupon,
    couponMessage,
    autoCoupons,
    couponLines,
    shipping,
    freeShipping,
    tax,
    taxName: store.name,
    donation,
    donationsEnabled,
    total: round(Math.max(0, subtotal - discount) + shipping + tax + donation),
    needsShipping,
    notices: cart.notices,
    currency: cart.currency,
  };
}

// ---- stock --------------------------------------------------------------------------------

/** Takes stock for one line: the default warehouse first, then the ones holding the most. */
export async function allocate(line: Pick<CartLine, "variant" | "quantity" | "stock" | "name">, reference: string): Promise<Array<{ warehouse: unknown; quantity: number }>> {
  if (line.stock === null) return [];
  const rows = await Inventory.find({ variant: line.variant, quantity: { $gt: 0 } }).lean();
  const warehouses = await Warehouse.find({ _id: { $in: rows.map((row) => row.warehouse) }, deleted_at: null, status: { $in: ["active", "full"] } }).select("is_default").lean();
  const usable = rows
    .filter((row) => warehouses.some((warehouse) => String(warehouse._id) === String(row.warehouse)))
    .sort((a, b) => Number(warehouses.find((w) => String(w._id) === String(b.warehouse))?.is_default) - Number(warehouses.find((w) => String(w._id) === String(a.warehouse))?.is_default) || b.quantity - a.quantity);
  let left = line.quantity;
  const taken: Array<{ warehouse: unknown; quantity: number }> = [];
  try {
    for (const row of usable) {
      if (left <= 0) break;
      const quantity = Math.min(left, row.quantity);
      await adjustStock({ variant: line.variant, warehouse: row.warehouse, change: -quantity, action: "fulfillment", note: `Order placed: ${reference}`, by: "Website", reference });
      taken.push({ warehouse: row.warehouse, quantity });
      left -= quantity;
    }
    if (left > 0) throw new StockError(`Sorry, ${line.name} sold out while you were checking out.`);
  } catch (error) {
    await giveBack(line.variant, taken, reference, "Order not placed");
    throw error;
  }
  return taken;
}

export async function giveBack(variant: unknown, taken: Array<{ warehouse: unknown; quantity: number }>, reference: string, note: string) {
  for (const row of taken) {
    await adjustStock({ variant, warehouse: row.warehouse, change: row.quantity, action: "cancelled", note, by: "System", reference }).catch((error) => logger.error("Could not give stock back", error));
  }
}

// ---- placing an order ---------------------------------------------------------------------

export interface PaymentChoice {
  method: "cod" | "wallet" | OnlineGateway;
  /** With COD and a pre-payment: the gateway the pre-payment goes through. */
  prepayVia?: OnlineGateway;
}

/** Ways to pay right now: COD and the online gateways that are switched on, with the COD pre-payment. */
export async function paymentOptions(total: number) {
  const gateways = await enabledGateways();
  const online = gateways.filter((gateway) => (ONLINE_GATEWAYS as readonly string[]).includes(gateway.id)).map((gateway) => gateway.id as OnlineGateway);
  const cod = gateways.find((gateway) => gateway.id === "cod");
  let prepay = 0;
  if (cod) {
    const amount = Number(cod.values.cod_prepayment_amount) || 0;
    prepay = cod.values.cod_prepayment_type === "percentage" ? round((total * Math.min(100, amount)) / 100) : Math.min(total, amount);
  }
  return { online, cod: !!cod && (prepay === 0 || online.length > 0), codPrepay: prepay };
}

export interface PlaceResult {
  orderId: string;
  number: string;
  payment: PayStart | null;
}

/** Places the order: totals again on the server, stock taken, coupon counted, payment started. */
export async function placeOrder(input: { customer: { id: string; name: string; email: string; phone: string }; address: AddressInput; coupon: string; notes: string; payment: PaymentChoice; ip: string; donation?: unknown }): Promise<PlaceResult> {
  await connectDb();
  const [country, state] = await Promise.all([Region.findById(input.address.country_id).select("name").lean(), input.address.state_id ? Region.findById(input.address.state_id).select("name").lean() : null]);
  if (!country) throw new OrderError("Choose your country.");
  const totals = await quote({ customerId: input.customer.id, countryId: input.address.country_id, stateId: input.address.state_id, coupon: input.coupon, donation: input.donation });
  if (!totals.lines.length) throw new OrderError("Your cart is empty.");
  if (totals.notices.length) throw new OrderError(`${totals.notices.join(" ")} Please check your cart again.`);
  if (input.coupon && !totals.coupon) throw new OrderError(totals.couponMessage || "This coupon code is not valid.");

  const options = await paymentOptions(totals.total);
  const method = input.payment.method;
  let payNow = 0;
  let gateway: OnlineGateway | null = null;
  if (method === "cod") {
    if (!options.cod) throw new OrderError("Cash on delivery is not available.");
    if (options.codPrepay > 0) {
      gateway = input.payment.prepayVia && options.online.includes(input.payment.prepayVia) ? input.payment.prepayVia : null;
      if (!gateway) throw new OrderError("Choose how to pay the advance for cash on delivery.");
      payNow = options.codPrepay;
    }
  } else if (method === "wallet") {
    const balance = await walletBalance(input.customer.id);
    if (balance + 0.001 < totals.total) throw new OrderError(`Your wallet balance (${money(totals.currency.symbol ?? "", balance)}) is not enough for this order.`);
  } else {
    if (!options.online.includes(method)) throw new OrderError("This payment method is not available.");
    gateway = method;
    payNow = totals.total;
  }

  const number = await nextOrderNumber();
  const taken: Array<{ variant: string; rows: Array<{ warehouse: unknown; quantity: number }> }> = [];
  const claimed: string[] = [];
  let walletLine: { id: string; amount: number } | null = null;
  try {
    for (const line of totals.lines) taken.push({ variant: line.variant, rows: await allocate(line, number) });
    for (const line of totals.couponLines) {
      if (!(await claimCouponUse(line.code)))
        throw new OrderError(totals.coupon?.code === line.code ? "This coupon has just been used up. Remove it to continue." : `The offer ${line.code} has just ended. Check your cart again.`);
      claimed.push(line.code);
    }
    const address = {
      name: input.address.name,
      email: input.address.email || input.customer.email,
      phone: input.address.phone || input.customer.phone,
      line1: input.address.line1,
      landmark: input.address.landmark,
      city: input.address.city,
      state: state?.name ?? "",
      country: country.name,
      pincode: input.address.pincode,
      country_id: input.address.country_id,
      state_id: input.address.state_id,
    };
    const order = await Order.create({
      number,
      customer: input.customer.id,
      email: address.email,
      phone: address.phone,
      items: totals.lines.map((line, index) => ({
        product: line.product,
        variant: line.variant,
        name: line.name,
        variant_name: line.variantName,
        sku: line.sku,
        image: line.image ?? "",
        quantity: line.quantity,
        mrp: line.mrp,
        unit_price: line.unitPrice,
        tax_rate: line.taxRateUsed,
        tax: line.taxAmount,
        total: line.total,
        digital: line.digital,
        requires_shipping: line.requiresShipping,
        allocations: taken[index].rows,
      })),
      subtotal: totals.subtotal,
      discount: totals.discount,
      coupon: totals.couponLines.map((line) => line.code).join(", "),
      coupon_lines: totals.couponLines,
      shipping: totals.shipping,
      tax: totals.tax,
      donation: totals.donation,
      total: totals.total,
      due: totals.total,
      currency: totals.currency,
      billing: address,
      shipping_address: address,
      status: "pending",
      payment_status: gateway ? "pending" : "unpaid",
      payment_method: method,
      stock_taken: true,
      notes: input.notes.slice(0, 1000),
      history: [{ status: "pending", note: "Order placed on the website", by: input.customer.name }],
      // Orders placed from the mobile app come through /api/v1.
      source: apiIdentity() ? "api" : "web",
      placed_ip: input.ip,
    });
    let payment: PayStart | null = null;
    if (method === "wallet") {
      // The wallet is charged last, so a failure before this point leaves it untouched.
      const line = await moveWallet({ customerId: input.customer.id, type: "debit", amount: totals.total, note: `Paid order ${number}`, by: input.customer.name, source: "order", order: { id: String(order._id), number } }).catch((error: unknown) => {
        throw error instanceof WalletError ? new OrderError(error.message) : error;
      });
      walletLine = { id: String(line._id), amount: totals.total };
      const reference = `wallet-${walletLine.id}`;
      await Order.updateOne({ _id: order._id }, { $push: { payments: { gateway: "wallet", reference, amount: totals.total, status: "initiated", note: "Paid from the wallet" } } });
      await clearCart();
      await markPaid(String(order._id), "wallet", reference, totals.total);
      return { orderId: String(order._id), number, payment: null };
    }
    if (gateway) {
      const config = (await enabledGateways()).find((item) => item.id === gateway)!;
      payment = await startPayment(gateway, config, { orderId: String(order._id), number, amount: payNow, currency: totals.currency.code || "INR", email: address.email, name: address.name, phone: address.phone });
      await Order.updateOne({ _id: order._id }, { $push: { payments: { gateway, reference: payment.reference, amount: payNow, status: "initiated", note: method === "cod" ? "Cash on delivery advance" : "" } } });
    }
    await clearCart();
    if (!gateway) await orderPlacedMessages(String(order._id));
    return { orderId: String(order._id), number, payment };
  } catch (error) {
    // Nothing is left half done: stock and the coupon go back.
    for (const row of taken) await giveBack(row.variant, row.rows, number, "Order not placed");
    if (claimed.length) await releaseCouponUse(claimed.join(", "));
    await Order.deleteOne({ number, payment_status: { $in: ["pending", "unpaid"] }, "payments.status": { $ne: "paid" } });
    if (walletLine) await moveWallet({ customerId: input.customer.id, type: "credit", amount: walletLine.amount, note: `Order ${number} was not placed`, by: "System", source: "reversal" }).catch(() => {});
    if (error instanceof StockError) throw new OrderError(error.message);
    throw error;
  }
}

// ---- after the payment --------------------------------------------------------------------

/** Records a confirmed payment once (repeat calls and webhooks change nothing). */
export async function markPaid(orderId: string, gateway: string, reference: string, amount: number): Promise<boolean> {
  await connectDb();
  const order = await Order.findOne({ _id: orderId, "payments.reference": reference });
  if (!order) return false;
  const entry = order.payments.find((payment) => payment.reference === reference);
  if (!entry || entry.status === "paid") return entry?.status === "paid";
  if (amount + 0.01 < (entry.amount ?? 0)) {
    logger.warn("Payment smaller than expected", { order: order.number, expected: entry.amount, amount });
    return false;
  }
  entry.status = "paid";
  entry.at = new Date();
  const paid = order.payments.filter((payment) => payment.status === "paid").reduce((sum, payment) => sum + (payment.amount ?? 0), 0);
  order.due = round(Math.max(0, order.total - paid));
  order.payment_status = order.due <= 0 ? "paid" : "partially_paid";
  if (order.payment_status === "paid") await stampDownloadExpiry(order, entry.at);
  if (order.status === "pending") order.status = "confirmed";
  order.history.push({ status: order.status, note: `Payment received via ${gateway} (${reference})`, by: "System", at: new Date() });
  await order.save();
  await orderPlacedMessages(orderId);
  return true;
}

export async function markFailed(orderId: string, reference: string, note: string): Promise<void> {
  await connectDb();
  const order = await Order.findOne({ _id: orderId, "payments.reference": reference });
  if (!order) return;
  const entry = order.payments.find((payment) => payment.reference === reference);
  if (!entry || entry.status !== "initiated") return;
  entry.status = "failed";
  entry.note = note.slice(0, 200);
  if (order.payment_status === "pending") order.payment_status = "failed";
  await order.save();
}

/** Stock taken for an order goes back (once), and its coupon use is released. */
export async function releaseOrderStock(orderId: string, note: string, by: string): Promise<void> {
  const order = await Order.findOneAndUpdate({ _id: orderId, stock_taken: true }, { $set: { stock_taken: false } }, { returnDocument: "before" }).lean();
  if (!order) return;
  for (const item of order.items) await giveBack(item.variant, (item.allocations ?? []).map((row) => ({ warehouse: row.warehouse, quantity: row.quantity ?? 0 })), order.number, note);
  if (order.coupon) await releaseCouponUse(order.coupon);
  void by;
}

/** Cancels an order: stock back, coupon released, history noted. */
export async function cancelOrder(orderId: string, reason: string, by: string, status: OrderStatus = "cancelled"): Promise<boolean> {
  await connectDb();
  // A delivered order can still be refunded, but no longer cancelled.
  const closed: OrderStatus[] = status === "refunded" ? ["cancelled", "refunded"] : ["cancelled", "refunded", "delivered"];
  const order = await Order.findOneAndUpdate({ _id: orderId, status: { $nin: closed } }, { $set: { status }, $push: { history: { status, note: reason, by, at: new Date() } } }, { returnDocument: "after" });
  if (!order) return false;
  await releaseOrderStock(orderId, `${status === "refunded" ? "Refunded" : "Cancelled"}: ${order.number}`, by);
  if (status === "cancelled") await returnWalletPayment(orderId, by);
  void notify("order_cancelled", { subject: `Order ${order.number} ${status}`, text: `Order ${order.number} was ${status}${reason ? `: ${reason}` : ""}.`, link: `/admin/orders/${orderId}` }, { inbox: { module: "Order", icon: "cart-x", href: `/admin/orders/${orderId}` } });
  return true;
}

/** What a cancelled order took from the wallet goes back to the wallet (once). */
export async function returnWalletPayment(orderId: string, by: string): Promise<number> {
  const order = await Order.findById(orderId);
  if (!order?.customer) return 0;
  const paid = order.payments.filter((payment) => payment.gateway === "wallet" && payment.status === "paid").reduce((sum, payment) => sum + (payment.amount ?? 0), 0);
  const back = order.payments.filter((payment) => payment.gateway === "wallet-refund").reduce((sum, payment) => sum + (payment.amount ?? 0), 0);
  const amount = round(paid - back);
  if (amount <= 0) return 0;
  const reference = `wallet-refund-${order._id}-${Math.round(back * 100)}`;
  // The refund line is written first and only once, so a retry cannot pay twice.
  const claimed = await Order.updateOne({ _id: orderId, "payments.reference": { $ne: reference } }, { $push: { payments: { gateway: "wallet-refund", reference, amount, status: "refunded", note: "Returned to the wallet", at: new Date() } } });
  if (!claimed.modifiedCount) return 0;
  await moveWallet({ customerId: String(order.customer), type: "credit", amount, note: `Order ${order.number} cancelled`, by, source: "refund", order: { id: orderId, number: order.number } });
  const all = order.payments.filter((payment) => payment.status === "paid").reduce((sum, payment) => sum + (payment.amount ?? 0), 0);
  await Order.updateOne({ _id: orderId }, { $set: { payment_status: amount + back >= all - 0.01 ? "refunded" : "partially_refunded" }, $push: { history: { status: order.status, note: `${amount} returned to the wallet`, by, at: new Date() } } });
  return amount;
}

/** Online orders that were never paid within an hour are cancelled, so their stock is sold again. */
export async function cancelAbandonedOrders(): Promise<number> {
  await connectDb();
  const stale = await Order.find({ status: "pending", payment_status: { $in: ["pending", "failed"] }, source: { $in: ["web", "api"] }, created_at: { $lt: new Date(Date.now() - 60 * 60_000) } }).select("_id").limit(200).lean();
  let count = 0;
  for (const row of stale) if (await cancelOrder(String(row._id), "Not paid within an hour", "System")) count++;
  return count;
}

const money = (symbol: string, value: number) => `${symbol}${value.toFixed(2)}`;

/** "Thank you" email to the buyer and a message to the admins. */
export async function orderPlacedMessages(orderId: string): Promise<void> {
  const order = await Order.findById(orderId).lean();
  if (!order) return;
  const site = await getSite();
  const symbol = order.currency?.symbol ?? "";
  const lines = order.items.map((item) => `${item.quantity} × ${item.name}${item.variant_name ? ` (${item.variant_name})` : ""}: ${money(symbol, item.total)}`).join("\n");
  const summary = [
    lines,
    "",
    `Subtotal: ${money(symbol, order.subtotal)}`,
    order.discount ? `Discount${order.coupon ? ` (${order.coupon})` : ""}: −${money(symbol, order.discount)}` : "",
    `Shipping: ${money(symbol, order.shipping)}`,
    `Tax: ${money(symbol, order.tax)}`,
    order.donation ? `Donation: ${money(symbol, order.donation)}` : "",
    `Total: ${money(symbol, order.total)}`,
    order.due > 0 && order.payment_method === "cod" ? `To pay on delivery: ${money(symbol, order.due)}` : "",
  ]
    .filter((line, index, list) => line !== "" || list[index - 1] !== "")
    .join("\n");
  const link = `${await getSiteUrl()}/account/orders/${order.number}`;
  if (order.email)
    await sendMail({
      to: order.email,
      subject: `Your order ${order.number} at ${site?.name ?? "our store"}`,
      text: `Hello ${order.billing?.name ?? ""},\n\nThank you for your order. We will let you know when it ships.\n\n${summary}`,
      action: { label: "View your order", url: link },
      source: "Order confirmation",
    }).catch(() => {});
  await whatsappCustomer(orderId, "Thank you, your order is placed", `Total: ${money(symbol, order.total)}${order.due > 0 && order.payment_method === "cod" ? ` (to pay on delivery: ${money(symbol, order.due)})` : ""}. We will let you know when it ships.`);
  await notify("order_created", { subject: `New order ${order.number} (${money(symbol, order.total)})`, text: `${order.billing?.name ?? "A customer"} placed order ${order.number}.\n\n${summary}`, link: `/admin/orders/${orderId}` }, { inbox: { module: "Order", icon: "cart-check", href: `/admin/orders/${orderId}` } });
  if (order.customer) await Customer.updateOne({ _id: order.customer }, { $set: { updated_at: new Date() } });
}
