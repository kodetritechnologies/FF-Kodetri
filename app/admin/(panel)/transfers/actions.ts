"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { plainText } from "@/lib/security/sanitize";
import { createTransfer, moveTransfer } from "@/lib/store/transfers";
import { Inventory } from "@/models/Inventory";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);

/** Product search for a transfer: variants the source warehouse holds, with how many. */
export async function sourceStockAction(warehouse: string, query: string): Promise<Array<{ id: string; label: string; sku: string; available: number }>> {
  if (!(await authorize("Warehouse", "view")) || !isId(warehouse)) return [];
  await connectDb();
  const rows = await Inventory.find({ warehouse, quantity: { $gt: 0 } }).select("variant product quantity").limit(2000).lean();
  const [variants, products] = await Promise.all([
    ProductVariant.find({ _id: { $in: rows.map((row) => row.variant) } }).select("name sku product").lean(),
    Product.find({ _id: { $in: rows.map((row) => row.product) }, deleted_at: null }).select("name").lean(),
  ]);
  const productName = new Map(products.map((row) => [String(row._id), row.name]));
  const needle = String(query ?? "").trim().toLowerCase();
  return variants
    .filter((variant) => productName.has(String(variant.product)))
    .map((variant) => {
      const name = productName.get(String(variant.product)) ?? "";
      return { id: String(variant._id), label: variant.name === name ? name : `${name} — ${variant.name}`, sku: variant.sku, available: rows.find((row) => String(row.variant) === String(variant._id))?.quantity ?? 0 };
    })
    .filter((item) => !needle || `${item.label} ${item.sku}`.toLowerCase().includes(needle))
    .slice(0, 30);
}

export async function createTransferAction(input: { from: string; to: string; items: Array<{ variant: string; quantity: number }>; note: string }): Promise<{ ok: boolean; message: string; id?: string }> {
  const actor = await authorize("Warehouse", "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const result = await createTransfer({ ...input, note: plainText(String(input?.note ?? "")), by: actor.name });
  if (!result.ok) return result;
  await logActivity({ module: "Warehouse", action: "created", actorId: actor.id, actorName: actor.name, targetId: result.id, summary: `Created stock transfer ${result.number}` });
  revalidatePath("/admin/transfers");
  return { ok: true, message: "Transfer order created successfully", id: result.id };
}

export async function moveTransferAction(id: string, to: "shipped" | "received" | "cancelled"): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Warehouse", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!["shipped", "received", "cancelled"].includes(to)) return { ok: false, message: "Unknown step." };
  const result = await moveTransfer(id, to, actor.name);
  if (result.ok) await logActivity({ module: "Warehouse", action: to, actorId: actor.id, actorName: actor.name, targetId: id, summary: `Stock transfer ${to}` });
  revalidatePath(`/admin/transfers/${id}`);
  revalidatePath("/admin/transfers");
  return result;
}
