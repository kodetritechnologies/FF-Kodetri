import "server-only";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { getSite } from "@/lib/site";
import { Customer } from "@/models/Customer";
import { File as FileModel } from "@/models/File";
import { Inventory } from "@/models/Inventory";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Region } from "@/models/Region";
import { Warehouse } from "@/models/Warehouse";
import { storeTaxRate } from "./cart";
import { allocate, giveBack, nextOrderNumber, orderPlacedMessages } from "./orders";
import { adjustStock, effectivePrice, StockError } from "./stock";

export class AdminOrderError extends Error {}

export interface AdminAddress {
  name: string;
  company: string;
  phone: string;
  line1: string;
  landmark: string;
  city: string;
  pincode: string;
  country_id: string;
  state_id: string;
}

export interface AdminOrderInput {
  customerId: string;
  /** Where the order goes. */
  address: AdminAddress;
  /** Where the bill goes; null: the same as the delivery address. */
  billing: AdminAddress | null;
  /** Catalog lines (a variant) or custom lines (no variant). Price empty: the current price. */
  items: Array<{ variant?: string; name?: string; price?: string; quantity: number; taxRate?: string }>;
  shipping: number;
  discount: number;
  method: string;
  markPaid: boolean;
  /** "" picks the warehouses itself (default first), "none" takes no stock, or one warehouse id. */
  warehouse: string;
  notes: string;
  notifyCustomer: boolean;
  by: string;
}

/** Orders that can still be edited: not shipped, closed or paid online through a gateway. */
export const EDITABLE_STATUSES = ["pending", "confirmed", "processing"] as const;

const round = (value: number) => Math.round(value * 100) / 100;
const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);
type Taken = Array<{ variant: string; rows: Array<{ warehouse: unknown; quantity: number }> }>;

async function snapshot(input: AdminAddress, email: string, what: string) {
  const [country, state] = await Promise.all([isId(input.country_id) ? Region.findById(input.country_id).select("name").lean() : null, isId(input.state_id) ? Region.findById(input.state_id).select("name").lean() : null]);
  if (!input.name || !input.line1 || !input.city || !country) throw new AdminOrderError(`Fill in the ${what} address (name, address, city and country).`);
  return { name: input.name, company: input.company, phone: input.phone, email, line1: input.line1, landmark: input.landmark, city: input.city, state: state?.name ?? "", country: country.name, pincode: input.pincode, country_id: input.country_id, state_id: input.state_id };
}

/** The lines and totals of an admin order, priced and taxed on the server. */
async function priceOrder(input: Pick<AdminOrderInput, "items" | "shipping" | "discount" | "address">) {
  if (!input.items.length) throw new AdminOrderError("Add at least one item.");
  if (input.items.length > 100) throw new AdminOrderError("An order can hold up to 100 lines.");
  const store = await storeTaxRate(input.address.country_id, input.address.state_id);
  const lines = [];
  for (const item of input.items) {
    const quantity = Math.trunc(Number(item.quantity));
    if (!Number.isFinite(quantity) || quantity < 1 || quantity > 9999) throw new AdminOrderError("Each line needs a quantity of at least 1.");
    const custom = item.price !== undefined && item.price !== "" ? round(Number(item.price)) : null;
    if (custom !== null && (!Number.isFinite(custom) || custom < 0)) throw new AdminOrderError("A price must be 0 or more.");
    if (item.variant) {
      if (!isId(item.variant)) throw new AdminOrderError("A product in the list no longer exists.");
      const variant = await ProductVariant.findById(item.variant).lean();
      const product = variant ? await Product.findOne({ _id: variant.product, deleted_at: null }).lean() : null;
      if (!variant || !product) throw new AdminOrderError("A product in the list no longer exists.");
      const unit = custom ?? effectivePrice(variant);
      const image = await FileModel.findById(variant.image ?? product.featured_image).select("path").lean();
      lines.push({ product: String(product._id), variant: String(variant._id), name: product.name, variant_name: product.type === "variable" ? variant.name : "", sku: variant.sku, image: image ? mediaUrl(image.path) : "", quantity, mrp: variant.price, unit_price: unit, tax_rate: product.taxable ? (product.tax_rate ?? store.rate) : 0, digital: product.is_digital, requires_shipping: product.requires_shipping && !product.is_digital, stock: variant.track_stock ? variant.stock : null, track: variant.track_stock });
    } else {
      const name = String(item.name ?? "").trim().slice(0, 200);
      if (!name || custom === null) throw new AdminOrderError("A custom line needs a name and a price.");
      const rate = item.taxRate === undefined || item.taxRate === "" ? 0 : Number(item.taxRate);
      if (!Number.isFinite(rate) || rate < 0 || rate > 100) throw new AdminOrderError("Tax must be between 0 and 100%.");
      lines.push({ product: null, variant: null, name, variant_name: "", sku: "", image: "", quantity, mrp: custom, unit_price: custom, tax_rate: rate, digital: false, requires_shipping: true, stock: null, track: false });
    }
  }
  const subtotal = round(lines.reduce((sum, line) => sum + line.unit_price * line.quantity, 0));
  const discount = round(Math.min(subtotal, Math.max(0, Number(input.discount) || 0)));
  const shipping = round(Math.max(0, Number(input.shipping) || 0));
  let tax = 0;
  const items = lines.map((line) => {
    const total = round(line.unit_price * line.quantity);
    const share = subtotal > 0 ? (total / subtotal) * discount : 0;
    const lineTax = round(((total - share) * line.tax_rate) / 100);
    tax += lineTax;
    return { ...line, total, tax: lineTax };
  });
  tax = round(tax);
  return { items, subtotal, discount, shipping, tax, total: round(subtotal - discount + shipping + tax) };
}

/** The lines as stored on the order: without the stock fields used while pricing. */
function orderItems(items: Awaited<ReturnType<typeof priceOrder>>["items"], taken: Taken) {
  return items.map((line, index) => {
    const stored: Record<string, unknown> = { ...line, allocations: taken[index]?.rows ?? [] };
    delete stored.stock;
    delete stored.track;
    return stored;
  });
}

/** Takes the stock of the lines: automatically, from one warehouse, or not at all. */
async function takeStock(items: Array<{ variant: string | null; quantity: number; stock: number | null; track: boolean; name: string }>, warehouse: string, reference: string): Promise<Taken> {
  const taken: Taken = [];
  if (warehouse === "none") return items.map((line) => ({ variant: line.variant ?? "", rows: [] }));
  const chosen = warehouse ? await Warehouse.findOne({ _id: isId(warehouse) ? warehouse : null, deleted_at: null }).select("name status").lean() : null;
  if (warehouse && !chosen) throw new AdminOrderError("Choose a warehouse that exists.");
  try {
    for (const line of items) {
      if (!line.variant || !line.track) {
        taken.push({ variant: line.variant ?? "", rows: [] });
        continue;
      }
      if (!chosen) {
        taken.push({ variant: line.variant, rows: await allocate({ variant: line.variant, quantity: line.quantity, stock: line.stock, name: line.name }, reference) });
        continue;
      }
      const here = (await Inventory.findOne({ variant: line.variant, warehouse: chosen._id }).select("quantity").lean())?.quantity ?? 0;
      if (here < line.quantity) throw new AdminOrderError(`${chosen.name} has only ${here} of ${line.name}.`);
      await adjustStock({ variant: line.variant, warehouse: chosen._id, change: -line.quantity, action: "fulfillment", note: `Order ${reference}`, by: "Admin", reference });
      taken.push({ variant: line.variant, rows: [{ warehouse: chosen._id, quantity: line.quantity }] });
    }
  } catch (error) {
    for (const row of taken) if (row.variant) await giveBack(row.variant, row.rows, reference, "Order not saved");
    if (error instanceof StockError) throw new AdminOrderError(error.message);
    throw error;
  }
  return taken;
}

/** "Create Order" in the admin panel: priced, taxed and (optionally) taken from stock on the server. */
export async function createAdminOrder(input: AdminOrderInput): Promise<{ id: string; number: string }> {
  await connectDb();
  const customer = isId(input.customerId) ? await Customer.findOne({ _id: input.customerId, deleted_at: null }).lean() : null;
  if (!customer) throw new AdminOrderError("Choose the customer.");
  const shippingAddress = await snapshot(input.address, customer.email ?? "", "delivery");
  const billing = input.billing ? await snapshot(input.billing, customer.email ?? "", "billing") : shippingAddress;
  const priced = await priceOrder(input);
  const number = await nextOrderNumber();
  const taken = await takeStock(priced.items, input.warehouse, number);
  try {
    const site = await getSite();
    const paid = input.markPaid ? priced.total : 0;
    const order = await Order.create({
      number,
      customer: customer._id,
      email: customer.email ?? "",
      phone: input.address.phone || customer.phone,
      items: orderItems(priced.items, taken),
      subtotal: priced.subtotal,
      discount: priced.discount,
      shipping: priced.shipping,
      tax: priced.tax,
      total: priced.total,
      due: round(priced.total - paid),
      currency: { code: site?.currency?.code ?? "", symbol: site?.currency?.symbol ?? "" },
      billing,
      shipping_address: shippingAddress,
      status: "confirmed",
      payment_status: input.markPaid ? "paid" : "unpaid",
      payment_method: input.method.slice(0, 40) || "cod",
      payments: input.markPaid ? [{ gateway: input.method || "cash", reference: `manual-${Date.now()}`, amount: priced.total, status: "paid", note: `Recorded by ${input.by}` }] : [],
      stock_taken: input.warehouse !== "none",
      notes: input.notes.slice(0, 1000),
      history: [{ status: "confirmed", note: "Order created in the admin panel", by: input.by }],
      source: "admin",
      created_by: input.by,
    });
    if (input.notifyCustomer) await orderPlacedMessages(String(order._id));
    return { id: String(order._id), number };
  } catch (error) {
    for (const row of taken) if (row.variant) await giveBack(row.variant, row.rows, number, "Order not created");
    throw error;
  }
}

/**
 * "Edit Order": new lines, quantities, prices, addresses, discount and shipping. The stock of the
 * old lines goes back and the new lines take theirs; when that fails, the old stock is taken again
 * as it was and nothing changes. Payments stay; what is due is worked out again.
 */
export async function updateAdminOrder(orderId: string, input: Omit<AdminOrderInput, "customerId" | "markPaid" | "notifyCustomer">): Promise<{ number: string; changes: string[] }> {
  await connectDb();
  const order = isId(orderId) ? await Order.findOne({ _id: orderId, deleted_at: null }) : null;
  if (!order) throw new AdminOrderError("Order not found.");
  if (!(EDITABLE_STATUSES as readonly string[]).includes(order.status)) throw new AdminOrderError("Only pending, confirmed or processing orders can be edited.");
  if (order.payments.some((payment) => payment.status === "refunded")) throw new AdminOrderError("A refunded order cannot be edited.");
  const email = order.email ?? "";
  const shippingAddress = await snapshot(input.address, email, "delivery");
  const billing = input.billing ? await snapshot(input.billing, email, "billing") : shippingAddress;
  const priced = await priceOrder(input);
  const paid = round(order.payments.filter((payment) => payment.status === "paid").reduce((sum, payment) => sum + (payment.amount ?? 0), 0));

  // Old stock back first, so the new lines can use it.
  const before = order.items.map((item) => ({ variant: item.variant ? String(item.variant) : "", rows: (item.allocations ?? []).map((row) => ({ warehouse: row.warehouse, quantity: row.quantity ?? 0 })) }));
  for (const row of before) if (row.variant && row.rows.length) await giveBack(row.variant, row.rows, order.number, "Order edited");
  let taken: Taken;
  try {
    taken = await takeStock(priced.items, input.warehouse, order.number);
  } catch (error) {
    for (const row of before)
      for (const part of row.rows) if (row.variant && part.quantity > 0) await adjustStock({ variant: row.variant, warehouse: part.warehouse, change: -part.quantity, action: "fulfillment", note: `Order ${order.number} (edit undone)`, by: input.by, reference: order.number }).catch(() => {});
    throw error;
  }

  const changes: string[] = [];
  const oldLines = order.items.map((item) => `${item.quantity} × ${item.name}${item.variant_name ? ` (${item.variant_name})` : ""} @ ${item.unit_price}`).join("; ");
  const newLines = priced.items.map((item) => `${item.quantity} × ${item.name}${item.variant_name ? ` (${item.variant_name})` : ""} @ ${item.unit_price}`).join("; ");
  if (oldLines !== newLines) changes.push("items");
  if (order.discount !== priced.discount) changes.push(`discount ${order.discount} → ${priced.discount}`);
  if (order.shipping !== priced.shipping) changes.push(`shipping ${order.shipping} → ${priced.shipping}`);
  if (JSON.stringify(order.shipping_address) !== JSON.stringify(shippingAddress)) changes.push("delivery address");
  if (JSON.stringify(order.billing) !== JSON.stringify(billing)) changes.push("billing address");
  if (order.total !== priced.total) changes.push(`total ${order.total} → ${priced.total}`);

  order.set({
    items: orderItems(priced.items, taken),
    subtotal: priced.subtotal,
    discount: priced.discount,
    shipping: priced.shipping,
    tax: priced.tax,
    total: priced.total,
    due: round(Math.max(0, priced.total - paid)),
    billing,
    shipping_address: shippingAddress,
    phone: input.address.phone || order.phone,
    payment_method: input.method.slice(0, 40) || order.payment_method,
    stock_taken: input.warehouse !== "none",
    notes: input.notes.slice(0, 1000),
  });
  if (paid > 0) order.set({ payment_status: paid >= priced.total - 0.009 ? "paid" : "partially_paid" });
  order.history.push({ status: order.status, note: `Order edited${changes.length ? `: ${changes.join(", ")}` : ""}`, by: input.by, at: new Date() });
  await order.save();
  return { number: order.number, changes };
}
