import "server-only";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { Inventory } from "@/models/Inventory";
import { InventoryLog, type STOCK_ACTIONS } from "@/models/InventoryLog";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Warehouse } from "@/models/Warehouse";

export type StockAction = (typeof STOCK_ACTIONS)[number];

export class StockError extends Error {}

/** The price a buyer pays: the sale price when it is set and lower than the price. */
export function effectivePrice(variant: { price: number; sale_price?: number | null }): number {
  const sale = variant.sale_price;
  return typeof sale === "number" && sale > 0 && sale < variant.price ? sale : variant.price;
}

/** The default warehouse; a "Main Warehouse" is made the first time stock is needed. */
export async function defaultWarehouse(): Promise<{ _id: Types.ObjectId; name: string }> {
  await connectDb();
  const found =
    (await Warehouse.findOne({ deleted_at: null, is_default: true }).select("name").lean()) ??
    (await Warehouse.findOne({ deleted_at: null }).sort({ created_at: 1 }).select("name").lean());
  if (found) return { _id: found._id as Types.ObjectId, name: found.name };
  const created = await new Warehouse({ name: "Main Warehouse", is_default: true }).save();
  return { _id: created._id as Types.ObjectId, name: created.name };
}

/** Recounts a variant's stock from its warehouses, then the product's totals and prices. */
export async function syncVariant(variantId: unknown): Promise<void> {
  const variant = await ProductVariant.findById(variantId).select("product").lean();
  if (!variant) return;
  const [sum] = await Inventory.aggregate<{ total: number }>([{ $match: { variant: new Types.ObjectId(String(variantId)) } }, { $group: { _id: null, total: { $sum: "$quantity" } } }]);
  await ProductVariant.updateOne({ _id: variantId }, { $set: { stock: sum?.total ?? 0 } });
  await syncProduct(variant.product);
}

/** Product totals from its variants: lowest and highest price, stock (null = unlimited), on sale. */
export async function syncProduct(productId: unknown): Promise<void> {
  const variants = await ProductVariant.find({ product: String(productId) }).select("price sale_price track_stock stock").lean();
  const prices = variants.map(effectivePrice);
  const unlimited = variants.some((variant) => !variant.track_stock);
  await Product.updateOne(
    { _id: productId },
    {
      $set: {
        price_min: prices.length ? Math.min(...prices) : 0,
        price_max: prices.length ? Math.max(...prices) : 0,
        stock: unlimited ? null : variants.reduce((sum, variant) => sum + (variant.stock ?? 0), 0),
        on_sale: variants.some((variant) => effectivePrice(variant) < variant.price),
      },
    },
  );
}

/**
 * Changes one warehouse's stock of a variant by `change` (+ or −) and logs it.
 * A reduction never takes stock below zero: it is refused instead.
 */
export async function adjustStock(input: {
  variant: unknown;
  warehouse: unknown;
  change: number;
  action: StockAction;
  note?: string;
  by: string;
  reference?: string;
}): Promise<number> {
  await connectDb();
  const change = Math.trunc(Number(input.change));
  if (!Number.isFinite(change) || change === 0) throw new StockError("Enter a change other than 0.");
  const variant = await ProductVariant.findById(input.variant).select("product name sku track_stock").lean();
  if (!variant) throw new StockError("Product variant not found.");
  const warehouse = await Warehouse.findOne({ _id: input.warehouse, deleted_at: null }).select("name").lean();
  if (!warehouse) throw new StockError("Warehouse not found.");

  let row;
  if (change > 0) {
    row = await Inventory.findOneAndUpdate(
      { variant: variant._id, warehouse: warehouse._id },
      { $inc: { quantity: change }, $setOnInsert: { product: variant.product } },
      { upsert: true, returnDocument: "after" },
    ).lean();
  } else {
    // Only succeeds when there is enough: two orders at once can never oversell.
    row = await Inventory.findOneAndUpdate({ variant: variant._id, warehouse: warehouse._id, quantity: { $gte: -change } }, { $inc: { quantity: change } }, { returnDocument: "after" }).lean();
    if (!row) {
      const current = (await Inventory.findOne({ variant: variant._id, warehouse: warehouse._id }).select("quantity").lean())?.quantity ?? 0;
      throw new StockError(`Not enough stock of ${variant.name}${variant.sku ? ` (${variant.sku})` : ""} in ${warehouse.name}: ${current} left, ${-change} needed.`);
    }
  }
  await InventoryLog.create({
    product: variant.product,
    variant: variant._id,
    warehouse: warehouse._id,
    change,
    resulting: row.quantity,
    action: input.action,
    note: String(input.note ?? "").slice(0, 300),
    by: input.by,
    reference: String(input.reference ?? "").slice(0, 60),
  });
  await syncVariant(variant._id);
  return row.quantity;
}

/** Sets a warehouse's stock to an exact number (logged as the difference). */
export async function setStock(input: { variant: unknown; warehouse: unknown; quantity: number; by: string; note?: string }): Promise<number> {
  await connectDb();
  const quantity = Math.max(0, Math.trunc(Number(input.quantity)));
  if (!Number.isFinite(quantity)) throw new StockError("Enter a number.");
  const current = (await Inventory.findOne({ variant: String(input.variant), warehouse: String(input.warehouse) }).select("quantity").lean())?.quantity ?? 0;
  if (current === quantity) return quantity;
  return adjustStock({ variant: input.variant, warehouse: input.warehouse, change: quantity - current, action: "adjustment", note: input.note || "Stock set by hand", by: input.by });
}

/** Stock of a variant per warehouse. */
export async function variantStock(variantId: unknown) {
  await connectDb();
  return Inventory.find({ variant: String(variantId) }).populate<{ warehouse: { _id: Types.ObjectId; name: string } }>("warehouse", "name").lean();
}
