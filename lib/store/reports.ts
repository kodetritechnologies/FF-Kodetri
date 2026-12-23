import "server-only";
import { connectDb } from "@/lib/db";
import { Customer } from "@/models/Customer";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";

export const REPORTS = [
  { key: "sales", label: "Sales", icon: "graph-up" },
  { key: "products", label: "Products", icon: "box-seam" },
  { key: "customers", label: "Customers", icon: "people" },
  { key: "payments", label: "Payments", icon: "credit-card" },
  { key: "coupons", label: "Coupons", icon: "ticket-perforated" },
  { key: "inventory", label: "Inventory", icon: "boxes" },
] as const;

export type ReportKey = (typeof REPORTS)[number]["key"];

export interface ReportColumn {
  key: string;
  label: string;
  /** "money" and "number" cells are right aligned; money gets the currency symbol. */
  kind?: "money" | "number" | "text";
}

export interface Report {
  columns: ReportColumn[];
  rows: Array<Record<string, string | number>>;
  cards: Array<{ label: string; value: number; kind?: "money" | "number" }>;
  chart?: { labels: string[]; series: Array<{ name: string; values: number[] }> };
  /** Inventory is "now", not for a date range. */
  undated?: boolean;
  note?: string;
}

const round = (value: number) => Math.round((value ?? 0) * 100) / 100;

/** Orders that count as sales: placed in the range and not cancelled. */
const sold = (start: Date, end: Date) => ({ deleted_at: null, created_at: { $gte: start, $lt: end }, status: { $ne: "cancelled" } });

const refundedOf = { $sum: { $map: { input: { $filter: { input: "$payments", cond: { $eq: ["$$this.status", "refunded"] } } }, in: "$$this.amount" } } };

export async function buildReport(key: ReportKey, range: { start: Date; end: Date; from: string; to: string }, timeZone: string, options: { low?: number } = {}): Promise<Report> {
  await connectDb();
  const match = sold(range.start, range.end);
  switch (key) {
    case "sales": {
      const rows = await Order.aggregate<{ _id: string; orders: number; items: number; subtotal: number; discount: number; shipping: number; tax: number; donation: number; total: number; refunded: number }>([
        { $match: match },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$created_at", timezone: timeZone } }, orders: { $sum: 1 }, items: { $sum: { $sum: "$items.quantity" } }, subtotal: { $sum: "$subtotal" }, discount: { $sum: "$discount" }, shipping: { $sum: "$shipping" }, tax: { $sum: "$tax" }, donation: { $sum: { $ifNull: ["$donation", 0] } }, total: { $sum: "$total" }, refunded: { $sum: refundedOf } } },
        { $sort: { _id: 1 } },
      ]);
      // Every day of the range has a row, also the days without orders.
      const days: string[] = [];
      for (let day = range.from; day <= range.to; ) {
        days.push(day);
        const next = new Date(`${day}T12:00:00Z`);
        next.setUTCDate(next.getUTCDate() + 1);
        day = next.toISOString().slice(0, 10);
      }
      const byDay = new Map(rows.map((row) => [row._id, row]));
      const table = days.map((day) => {
        const row = byDay.get(day);
        return { day, orders: row?.orders ?? 0, items: row?.items ?? 0, subtotal: round(row?.subtotal ?? 0), discount: round(row?.discount ?? 0), shipping: round(row?.shipping ?? 0), tax: round(row?.tax ?? 0), donation: round(row?.donation ?? 0), total: round(row?.total ?? 0), refunded: round(row?.refunded ?? 0), net: round((row?.total ?? 0) - (row?.refunded ?? 0)) };
      });
      const sum = (field: keyof (typeof table)[number]) => round(table.reduce((total, row) => total + Number(row[field]), 0));
      const orders = sum("orders");
      return {
        columns: [
          { key: "day", label: "Date" },
          { key: "orders", label: "Orders", kind: "number" },
          { key: "items", label: "Items", kind: "number" },
          { key: "subtotal", label: "Gross sales", kind: "money" },
          { key: "discount", label: "Discounts", kind: "money" },
          { key: "shipping", label: "Shipping", kind: "money" },
          { key: "tax", label: "Tax", kind: "money" },
          // Donations added at checkout are part of the total.
          ...(sum("donation") > 0 ? [{ key: "donation", label: "Donations", kind: "money" as const }] : []),
          { key: "total", label: "Total", kind: "money" },
          { key: "refunded", label: "Refunds", kind: "money" },
          { key: "net", label: "Net sales", kind: "money" },
        ],
        rows: [...table].reverse(),
        cards: [
          { label: "Net sales", value: sum("net"), kind: "money" },
          { label: "Orders", value: orders, kind: "number" },
          { label: "Average order", value: orders ? round(sum("total") / orders) : 0, kind: "money" },
          { label: "Items sold", value: sum("items"), kind: "number" },
        ],
        chart: { labels: table.map((row) => row.day), series: [{ name: "Net sales", values: table.map((row) => row.net) }] },
        note: "Cancelled orders are left out. Days follow the site time zone.",
      };
    }
    case "products": {
      const rows = await Order.aggregate<{ _id: unknown; name: string; variant: string; sku: string; quantity: number; revenue: number; orders: number }>([
        { $match: match },
        { $unwind: "$items" },
        { $group: { _id: "$items.variant", name: { $last: "$items.name" }, variant: { $last: "$items.variant_name" }, sku: { $last: "$items.sku" }, quantity: { $sum: "$items.quantity" }, revenue: { $sum: "$items.total" }, orders: { $sum: 1 } } },
        { $sort: { quantity: -1, revenue: -1 } },
        { $limit: 500 },
      ]);
      return {
        columns: [
          { key: "name", label: "Product" },
          { key: "variant", label: "Variant" },
          { key: "sku", label: "SKU" },
          { key: "orders", label: "Orders", kind: "number" },
          { key: "quantity", label: "Quantity sold", kind: "number" },
          { key: "revenue", label: "Sales", kind: "money" },
        ],
        rows: rows.map((row) => ({ name: row.name, variant: row.variant && row.variant !== row.name ? row.variant : "", sku: row.sku, orders: row.orders, quantity: row.quantity, revenue: round(row.revenue) })),
        cards: [
          { label: "Products sold", value: rows.length, kind: "number" },
          { label: "Quantity sold", value: rows.reduce((sum, row) => sum + row.quantity, 0), kind: "number" },
          { label: "Product sales", value: round(rows.reduce((sum, row) => sum + row.revenue, 0)), kind: "money" },
        ],
        note: "Best sellers first. Sales are line totals with tax.",
      };
    }
    case "customers": {
      const [rows, created] = await Promise.all([
        Order.aggregate<{ _id: unknown; name: string; email: string; orders: number; spent: number; last: Date }>([
          { $match: match },
          { $group: { _id: { $ifNull: ["$customer", "$email"] }, name: { $last: "$billing.name" }, email: { $last: "$email" }, orders: { $sum: 1 }, spent: { $sum: "$total" }, last: { $max: "$created_at" } } },
          { $sort: { spent: -1 } },
          { $limit: 500 },
        ]),
        Customer.countDocuments({ deleted_at: null, created_at: { $gte: range.start, $lt: range.end } }),
      ]);
      return {
        columns: [
          { key: "name", label: "Customer" },
          { key: "email", label: "Email" },
          { key: "orders", label: "Orders", kind: "number" },
          { key: "spent", label: "Spent", kind: "money" },
          { key: "average", label: "Average order", kind: "money" },
          { key: "last", label: "Last order" },
        ],
        rows: rows.map((row) => ({ name: row.name ?? "", email: row.email ?? "", orders: row.orders, spent: round(row.spent), average: round(row.spent / row.orders), last: new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(row.last) })),
        cards: [
          { label: "Buying customers", value: rows.length, kind: "number" },
          { label: "New sign-ups", value: created, kind: "number" },
          { label: "Repeat buyers", value: rows.filter((row) => row.orders > 1).length, kind: "number" },
        ],
        note: "Top spenders first. Guest orders are grouped by email.",
      };
    }
    case "payments": {
      const rows = await Order.aggregate<{ _id: string; orders: number; total: number; due: number; refunded: number }>([
        { $match: match },
        { $group: { _id: "$payment_method", orders: { $sum: 1 }, total: { $sum: "$total" }, due: { $sum: "$due" }, refunded: { $sum: refundedOf } } },
        { $sort: { total: -1 } },
      ]);
      const NAMES: Record<string, string> = { cod: "Cash on delivery", stripe: "Stripe", razorpay: "Razorpay", paypal: "PayPal", phonepe: "PhonePe", wallet: "Wallet", manual: "Manual (admin)" };
      return {
        columns: [
          { key: "method", label: "Payment method" },
          { key: "orders", label: "Orders", kind: "number" },
          { key: "total", label: "Order total", kind: "money" },
          { key: "collected", label: "Collected", kind: "money" },
          { key: "due", label: "Still due", kind: "money" },
          { key: "refunded", label: "Refunded", kind: "money" },
        ],
        rows: rows.map((row) => ({ method: NAMES[row._id] ?? row._id ?? "—", orders: row.orders, total: round(row.total), collected: round(row.total - row.due), due: round(row.due), refunded: round(row.refunded) })),
        cards: [
          { label: "Collected", value: round(rows.reduce((sum, row) => sum + row.total - row.due, 0)), kind: "money" },
          { label: "Still due", value: round(rows.reduce((sum, row) => sum + row.due, 0)), kind: "money" },
          { label: "Refunded", value: round(rows.reduce((sum, row) => sum + row.refunded, 0)), kind: "money" },
        ],
      };
    }
    case "coupons": {
      const rows = await Order.aggregate<{ _id: string; orders: number; discount: number; total: number }>([
        { $match: { ...match, coupon: { $gt: "" } } },
        // Each coupon of an order counts with its own share; older orders kept one code and the whole discount.
        { $project: { total: 1, lines: { $cond: [{ $gt: [{ $size: { $ifNull: ["$coupon_lines", []] } }, 0] }, "$coupon_lines", [{ code: "$coupon", discount: "$discount" }]] } } },
        { $unwind: "$lines" },
        { $group: { _id: "$lines.code", orders: { $sum: 1 }, discount: { $sum: "$lines.discount" }, total: { $sum: "$total" } } },
        { $sort: { orders: -1 } },
      ]);
      return {
        columns: [
          { key: "code", label: "Coupon" },
          { key: "orders", label: "Orders", kind: "number" },
          { key: "discount", label: "Discount given", kind: "money" },
          { key: "total", label: "Sales with it", kind: "money" },
        ],
        rows: rows.map((row) => ({ code: row._id, orders: row.orders, discount: round(row.discount), total: round(row.total) })),
        cards: [
          { label: "Orders with a coupon", value: rows.reduce((sum, row) => sum + row.orders, 0), kind: "number" },
          { label: "Discount given", value: round(rows.reduce((sum, row) => sum + row.discount, 0)), kind: "money" },
        ],
      };
    }
    case "inventory": {
      const low = Math.max(0, Math.min(10_000, Math.trunc(options.low ?? 5)));
      const variants = await ProductVariant.find({ track_stock: true, stock: { $lte: low } }).sort({ stock: 1 }).limit(1000).select("product name sku stock price sale_price").lean();
      const products = new Map((await Product.find({ _id: { $in: variants.map((row) => row.product) }, deleted_at: null }).select("name status").lean()).map((row) => [String(row._id), row]));
      const live = variants.filter((row) => products.has(String(row.product)));
      const [value] = await ProductVariant.aggregate<{ units: number; value: number }>([{ $match: { track_stock: true, stock: { $gt: 0 } } }, { $group: { _id: null, units: { $sum: "$stock" }, value: { $sum: { $multiply: ["$stock", { $ifNull: ["$sale_price", "$price"] }] } } } }]);
      return {
        columns: [
          { key: "product", label: "Product" },
          { key: "variant", label: "Variant" },
          { key: "sku", label: "SKU" },
          { key: "status", label: "Status" },
          { key: "stock", label: "In stock", kind: "number" },
          { key: "price", label: "Price", kind: "money" },
        ],
        rows: live.map((row) => {
          const product = products.get(String(row.product))!;
          return { product: product.name, variant: row.name !== product.name ? row.name : "", sku: row.sku, status: row.stock <= 0 ? "Out of stock" : "Low stock", stock: row.stock, price: round(row.sale_price ?? row.price) };
        }),
        cards: [
          { label: "Out of stock", value: live.filter((row) => row.stock <= 0).length, kind: "number" },
          { label: `Low stock (≤ ${low})`, value: live.filter((row) => row.stock > 0).length, kind: "number" },
          { label: "Units in stock", value: value?.units ?? 0, kind: "number" },
          { label: "Stock value", value: round(value?.value ?? 0), kind: "money" },
        ],
        undated: true,
        note: `Variants with stock tracking and ${low} or fewer in stock. Stock value uses the selling price.`,
      };
    }
  }
}

/** The report as CSV text (cells that look like formulas are made safe for spreadsheets). */
export function reportCsv(report: Report): string {
  const cell = (value: unknown) => {
    let text = String(value ?? "");
    if (/^[=+\-@\t\r]/.test(text) && Number.isNaN(Number(text))) text = `'${text}`;
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [report.columns.map((column) => cell(column.label)).join(","), ...report.rows.map((row) => report.columns.map((column) => cell(row[column.key])).join(","))].join("\r\n");
}
