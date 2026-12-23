import "server-only";
import { whatsappCustomer } from "@/lib/notifications/customer-whatsapp";
import { connectDb } from "@/lib/db";
import { sendMail } from "@/lib/mail";
import { notify } from "@/lib/notifications";
import { getSite, getSiteUrl } from "@/lib/site";
import { Order, type OrderStatus } from "@/models/Order";
import { stampDownloadExpiry } from "./downloads";
import { cancelOrder, releaseOrderStock } from "./orders";
import { moveWallet, WalletError } from "./wallet";

/** Which status an order may move to next (the reference let any status be set). */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "shipped", "cancelled"],
  processing: ["shipped", "cancelled"],
  shipped: ["delivered", "cancelled"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};

export const STATUS_LABEL: Record<OrderStatus, string> = { pending: "Pending", confirmed: "Confirmed", processing: "Processing", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", refunded: "Refunded" };

export class OrderAdminError extends Error {}

const round = (value: number) => Math.round(value * 100) / 100;

/** Tells the buyer what happened to the order. */
async function tellCustomer(orderId: string, subject: string, text: string) {
  await whatsappCustomer(orderId, subject, text);
  const order = await Order.findById(orderId).select("email number billing").lean();
  if (!order?.email) return;
  const [site, base] = await Promise.all([getSite(), getSiteUrl()]);
  await sendMail({
    to: order.email,
    subject: `${subject} · ${site?.name ?? "Order"} #${order.number}`,
    text: `Hello ${order.billing?.name ?? ""},\n\n${text}`,
    action: { label: "View your order", url: `${base}/account/orders/${encodeURIComponent(order.number)}` },
    source: "Order update",
  }).catch(() => {});
}

export async function changeStatus(orderId: string, to: OrderStatus, input: { note: string; by: string; notify: boolean; tracking?: { carrier: string; number: string; url: string } }): Promise<void> {
  await connectDb();
  const order = await Order.findOne({ _id: orderId, deleted_at: null }).lean();
  if (!order) throw new OrderAdminError("Order not found.");
  if (!NEXT_STATUS[order.status].includes(to)) throw new OrderAdminError(`A ${STATUS_LABEL[order.status].toLowerCase()} order cannot become ${STATUS_LABEL[to].toLowerCase()}.`);
  if (to === "cancelled" || to === "refunded") {
    if (to === "refunded" && !["paid", "partially_paid", "partially_refunded", "refunded"].includes(order.payment_status)) throw new OrderAdminError("Only a paid order can be refunded. Cancel it instead.");
    if (!(await cancelOrder(orderId, input.note || (to === "refunded" ? "Refunded" : "Cancelled by the store"), input.by, to))) throw new OrderAdminError("The order was changed by someone else. Reload and try again.");
    if (to === "refunded") await Order.updateOne({ _id: orderId }, { $set: { payment_status: "refunded" } });
  } else {
    const set: Record<string, unknown> = { status: to };
    if (to === "shipped" && input.tracking) set.tracking = { carrier: input.tracking.carrier.slice(0, 80), number: input.tracking.number.slice(0, 80), url: /^https?:\/\//.test(input.tracking.url) ? input.tracking.url.slice(0, 500) : "" };
    // A cash-on-delivery order is paid when it is delivered.
    const result = await Order.updateOne({ _id: orderId, status: order.status }, { $set: set, $push: { history: { status: to, note: input.note, by: input.by, at: new Date() } } });
    if (!result.modifiedCount) throw new OrderAdminError("The order was changed by someone else. Reload and try again.");
  }
  if (input.notify) {
    const messages: Partial<Record<OrderStatus, [string, string]>> = {
      confirmed: ["Order confirmed", "Your order is confirmed and will be prepared soon."],
      processing: ["Order being prepared", "We are preparing your order."],
      shipped: ["Order shipped", `Your order is on its way.${input.tracking?.number ? `\n\nCarrier: ${input.tracking.carrier}\nTracking number: ${input.tracking.number}${input.tracking.url ? `\nTrack it: ${input.tracking.url}` : ""}` : ""}`],
      delivered: ["Order delivered", "Your order was delivered. Thank you for shopping with us!"],
      cancelled: ["Order cancelled", `Your order was cancelled.${input.note ? `\n\nReason: ${input.note}` : ""}`],
      refunded: ["Order refunded", "Your payment was refunded. It can take a few days to show in your account."],
    };
    const message = messages[to];
    if (message) await tellCustomer(orderId, message[0], message[1]);
  }
}

/** "Record Payment": cash collected on delivery, a bank transfer, or a payment taken by hand. */
export async function recordPayment(orderId: string, input: { amount: number; method: string; reference: string; by: string }): Promise<void> {
  await connectDb();
  const order = await Order.findOne({ _id: orderId, deleted_at: null });
  if (!order) throw new OrderAdminError("Order not found.");
  if (["cancelled", "refunded"].includes(order.status)) throw new OrderAdminError("This order is closed.");
  const amount = round(Number(input.amount));
  if (!Number.isFinite(amount) || amount <= 0) throw new OrderAdminError("Enter the amount received.");
  if (amount > order.due + 0.01) throw new OrderAdminError(`Only ${order.due} is still due.`);
  let reference = input.reference.slice(0, 100) || `manual-${Date.now()}`;
  if (input.method === "wallet") {
    if (!order.customer) throw new OrderAdminError("This order has no customer account, so there is no wallet to pay from.");
    try {
      const line = await moveWallet({ customerId: String(order.customer), type: "debit", amount, note: `Paid order ${order.number}`, by: input.by, source: "order", order: { id: orderId, number: order.number } });
      reference = `wallet-${line._id}`;
    } catch (error) {
      throw error instanceof WalletError ? new OrderAdminError(error.message) : error;
    }
  }
  order.payments.push({ gateway: input.method.slice(0, 40) || "cash", reference, amount, status: "paid", note: `Recorded by ${input.by}`, at: new Date() });
  order.due = round(Math.max(0, order.due - amount));
  order.payment_status = order.due <= 0 ? "paid" : "partially_paid";
  if (order.payment_status === "paid") await stampDownloadExpiry(order);
  order.history.push({ status: order.status, note: `Payment of ${amount} recorded (${input.method || "cash"})`, by: input.by, at: new Date() });
  try {
    await order.save();
  } catch (error) {
    if (input.method === "wallet") await moveWallet({ customerId: String(order.customer), type: "credit", amount, note: `Payment on order ${order.number} not saved`, by: "System", source: "reversal" }).catch(() => {});
    throw error;
  }
}

/** "Record Refund": money returned to the buyer (outside the website, at the gateway or in cash). */
export async function recordRefund(orderId: string, input: { amount: number; note: string; restock: boolean; by: string; toWallet?: boolean }): Promise<void> {
  await connectDb();
  const order = await Order.findOne({ _id: orderId, deleted_at: null });
  if (!order) throw new OrderAdminError("Order not found.");
  const paid = round(order.payments.filter((payment) => payment.status === "paid").reduce((sum, payment) => sum + (payment.amount ?? 0), 0));
  const refunded = round(order.payments.filter((payment) => payment.status === "refunded").reduce((sum, payment) => sum + (payment.amount ?? 0), 0));
  const amount = round(Number(input.amount));
  if (!Number.isFinite(amount) || amount <= 0) throw new OrderAdminError("Enter the refund amount.");
  if (amount > paid - refunded + 0.01) throw new OrderAdminError(`At most ${round(paid - refunded)} can be refunded.`);
  if (input.toWallet && !order.customer) throw new OrderAdminError("This order has no customer account, so there is no wallet to refund to.");
  order.payments.push({ gateway: input.toWallet ? "wallet-refund" : "refund", reference: `refund-${Date.now()}`, amount, status: "refunded", note: input.note.slice(0, 200), at: new Date() });
  const full = amount + refunded >= paid - 0.01;
  order.payment_status = full ? "refunded" : "partially_refunded";
  if (full && order.status !== "cancelled") order.status = "refunded";
  order.history.push({ status: order.status, note: `Refund of ${amount} recorded${input.note ? `: ${input.note}` : ""}`, by: input.by, at: new Date() });
  await order.save();
  if (input.toWallet) await moveWallet({ customerId: String(order.customer), type: "credit", amount, note: `Refund for order ${order.number}${input.note ? `: ${input.note}` : ""}`, by: input.by, source: "refund", order: { id: orderId, number: order.number } });
  if (input.restock) await releaseOrderStock(orderId, `Refund: ${order.number}`, input.by);
  void notify("refund", { subject: `Refund on order ${order.number}`, text: `${input.by} recorded a refund of ${amount} on order ${order.number}.`, link: `/admin/orders/${orderId}` }, { skipEmail: true });
  await tellCustomer(orderId, "Refund issued", `A refund of ${order.currency?.symbol ?? ""}${amount} was issued for your order${input.toWallet ? " to your wallet on our store" : ""}.${input.note ? `\n\n${input.note}` : ""}`);
}
