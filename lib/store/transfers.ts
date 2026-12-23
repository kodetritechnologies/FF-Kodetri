import "server-only";
import { randomBytes } from "crypto";
import { connectDb } from "@/lib/db";
import { Inventory } from "@/models/Inventory";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { StockTransfer } from "@/models/StockTransfer";
import { Warehouse } from "@/models/Warehouse";
import { adjustStock, StockError } from "./stock";

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);

/** "TRF-261016-4F2A": the date plus a random part. */
function transferNumber(): string {
  const now = new Date();
  const day = `${String(now.getUTCFullYear()).slice(2)}${String(now.getUTCMonth() + 1).padStart(2, "0")}${String(now.getUTCDate()).padStart(2, "0")}`;
  return `TRF-${day}-${randomBytes(2).toString("hex").toUpperCase()}`;
}

/** "Initiate New Transfer": checked against the source's stock right away. */
export async function createTransfer(input: { from: string; to: string; items: Array<{ variant: string; quantity: number }>; note: string; by: string }): Promise<{ ok: true; id: string; number: string } | { ok: false; message: string }> {
  if (!isId(input.from) || !isId(input.to)) return { ok: false, message: "Choose the source and the destination warehouse." };
  if (input.from === input.to) return { ok: false, message: "Source and destination warehouses cannot be the same" };
  await connectDb();
  const warehouses = await Warehouse.find({ _id: { $in: [input.from, input.to] }, deleted_at: null }).select("name").lean();
  if (warehouses.length !== 2) return { ok: false, message: "Warehouse not found." };
  // One line per variant (two lines of the same variant are added up).
  const merged = new Map<string, number>();
  for (const item of input.items ?? []) {
    const quantity = Math.trunc(Number(item?.quantity));
    if (!isId(item?.variant)) continue;
    if (!Number.isFinite(quantity) || quantity < 1) return { ok: false, message: "Each item needs a quantity of at least 1." };
    merged.set(item.variant, (merged.get(item.variant) ?? 0) + quantity);
  }
  if (merged.size === 0) return { ok: false, message: "Add at least one product to transfer." };
  if (merged.size > 200) return { ok: false, message: "A transfer can hold up to 200 products." };
  const variants = await ProductVariant.find({ _id: { $in: [...merged.keys()] }, track_stock: true }).select("product name sku").lean();
  if (variants.length !== merged.size) return { ok: false, message: "A product in the list no longer exists or does not track stock." };
  const products = new Map((await Product.find({ _id: { $in: variants.map((variant) => variant.product) } }).select("name").lean()).map((row) => [String(row._id), row.name]));
  const stock = new Map((await Inventory.find({ warehouse: input.from, variant: { $in: variants.map((variant) => variant._id) } }).select("variant quantity").lean()).map((row) => [String(row.variant), row.quantity]));
  const items = [];
  for (const variant of variants) {
    const name = products.get(String(variant.product)) ?? "";
    const label = variant.name === name ? name : `${name} — ${variant.name}`;
    const wanted = merged.get(String(variant._id)) ?? 0;
    const available = stock.get(String(variant._id)) ?? 0;
    if (wanted > available) return { ok: false, message: `Only ${available} of ${label} in ${warehouses.find((row) => String(row._id) === input.from)?.name}.` };
    items.push({ product: variant.product, variant: variant._id, name: label, sku: variant.sku, quantity: wanted });
  }
  const doc = await new StockTransfer({ number: transferNumber(), from: input.from, to: input.to, items, note: String(input.note ?? "").slice(0, 500), by: input.by, history: [{ status: "pending", at: new Date(), by: input.by }] }).save();
  return { ok: true, id: String(doc._id), number: doc.number };
}

/**
 * Moves a transfer on: pending → shipped (stock leaves the source), shipped → received
 * (stock arrives), or cancelled (stock already shipped goes back). The status is claimed first,
 * so a double click never moves stock twice.
 */
export async function moveTransfer(id: string, to: "shipped" | "received" | "cancelled", by: string): Promise<{ ok: boolean; message: string }> {
  if (!isId(id)) return { ok: false, message: "Transfer not found." };
  await connectDb();
  const allowed: Record<typeof to, string[]> = { shipped: ["pending"], received: ["shipped"], cancelled: ["pending", "shipped"] };
  const claim: Record<string, unknown> = { _id: id, status: { $in: allowed[to] } };
  const before = await StockTransfer.findOneAndUpdate(claim, { $set: { status: to }, $push: { history: { status: to, at: new Date(), by } } }, { returnDocument: "before" }).lean();
  if (!before) {
    const current = await StockTransfer.findById(id).select("status").lean();
    return { ok: false, message: current ? `This transfer is ${current.status} and cannot be ${to === "shipped" ? "shipped" : to === "received" ? "received" : "cancelled"}.` : "Transfer not found." };
  }
  const undo = async () => StockTransfer.updateOne({ _id: id }, { $set: { status: before.status }, $pop: { history: 1 } });
  try {
    if (to === "shipped") {
      const done: Array<{ variant: unknown; quantity: number }> = [];
      try {
        for (const item of before.items) {
          await adjustStock({ variant: item.variant, warehouse: before.from, change: -(item.quantity ?? 0), action: "transfer_out", note: "Transfer Out", by, reference: before.number });
          done.push({ variant: item.variant, quantity: item.quantity ?? 0 });
        }
      } catch (error) {
        // Put back what already left, so the transfer is all or nothing.
        for (const item of done) await adjustStock({ variant: item.variant, warehouse: before.from, change: item.quantity, action: "transfer_in", note: "Shipping undone", by, reference: before.number });
        await undo();
        throw error;
      }
      return { ok: true, message: "Transfer marked as shipped" };
    }
    if (to === "received") {
      for (const item of before.items) await adjustStock({ variant: item.variant, warehouse: before.to, change: item.quantity ?? 0, action: "transfer_in", note: "Transfer In", by, reference: before.number });
      return { ok: true, message: "Transfer marked as received" };
    }
    if (before.status === "shipped")
      for (const item of before.items) await adjustStock({ variant: item.variant, warehouse: before.from, change: item.quantity ?? 0, action: "transfer_in", note: "Cancelled Transfer Return", by, reference: before.number });
    return { ok: true, message: "Transfer order cancelled" };
  } catch (error) {
    if (error instanceof StockError) return { ok: false, message: error.message };
    throw error;
  }
}
