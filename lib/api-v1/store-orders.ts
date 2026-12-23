import "server-only";
import { absolute } from "./handler";
import type { OrderDoc } from "@/models/Order";

type OrderRow = OrderDoc & { created_at: Date };

/** What the customer may do with an order now (same rules as the website's order page). */
export const orderChoices = (order: Pick<OrderDoc, "status" | "payment_status" | "payments">) => ({
  canPay: order.status === "pending" && ["pending", "failed"].includes(order.payment_status) && order.payments.length > 0,
  canCancel: ["pending", "confirmed"].includes(order.status) && !["paid", "partially_paid"].includes(order.payment_status),
});

/** One line of "My orders". */
export const orderSummary = (order: OrderRow) => ({
  number: order.number,
  date: order.created_at,
  status: order.status,
  paymentStatus: order.payment_status,
  items: order.items.reduce((sum, item) => sum + item.quantity, 0),
  image: absolute(order.items[0]?.image),
  total: order.total,
  currency: order.currency,
});

/** The whole order for its detail screen. Admin notes and stock details stay private. */
export const orderDetail = (order: OrderRow) => ({
  ...orderSummary(order),
  ...orderChoices(order),
  lines: order.items.map((item) => ({ product: item.product ? String(item.product) : null, variant: item.variant ? String(item.variant) : null, name: item.name, variantName: item.variant_name, sku: item.sku, image: absolute(item.image), quantity: item.quantity, unitPrice: item.unit_price, tax: item.tax, total: item.total, digital: item.digital })),
  subtotal: order.subtotal,
  discount: order.discount,
  coupon: order.coupon,
  shipping: order.shipping,
  tax: order.tax,
  donation: order.donation ?? 0,
  due: order.due,
  paymentMethod: order.payment_method,
  payments: order.payments.map((payment) => ({ gateway: payment.gateway, amount: payment.amount, status: payment.status, at: payment.at })),
  address: order.shipping_address ?? null,
  notes: order.notes,
  tracking: order.tracking?.number ? order.tracking : null,
  history: order.history.map((row) => ({ status: row.status, note: row.note, at: row.at })),
});
