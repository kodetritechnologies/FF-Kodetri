"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { searchFilter } from "@/lib/paginate";
import { plainText } from "@/lib/security/sanitize";
import { moveWallet, WalletError } from "@/lib/store/wallet";
import { Customer } from "@/models/Customer";

const isId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);

/** Customer search for the "Add Transaction" box. */
export async function walletCustomersAction(query: string) {
  if (!(await authorize("Wallet", "create"))) return [];
  await connectDb();
  const text = String(query ?? "").trim().slice(0, 60);
  const rows = await Customer.find({ deleted_at: null, ...(text ? searchFilter(text, ["name", "email", "phone"]) : {}) }).sort({ updated_at: -1 }).limit(15).select("name email phone wallet_balance").lean();
  return rows.map((row) => ({ id: String(row._id), name: row.name, contact: row.email || row.phone || "", balance: Math.round((row.wallet_balance ?? 0) * 100) / 100 }));
}

/** Credit or debit a customer's wallet by hand. */
export async function walletMoveAction(input: { customerId: string; type: string; amount: number; note: string }): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Wallet", "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(input?.customerId)) return { ok: false, message: "Choose a customer." };
  const type = input.type === "debit" ? "debit" : "credit";
  const note = plainText(String(input.note ?? "")).trim();
  if (!note) return { ok: false, message: "Write a short reason (the customer sees it)." };
  try {
    const line = await moveWallet({ customerId: input.customerId, type, amount: Number(input.amount), note, by: actor.name, source: "admin" });
    await logActivity({ module: "Wallet", action: type, actorId: actor.id, actorName: actor.name, targetId: input.customerId, summary: `${type === "credit" ? "Added" : "Took"} ${line.amount} ${type === "credit" ? "to" : "from"} a customer wallet: ${note}` });
    revalidatePath("/admin/wallet");
    revalidatePath(`/admin/customers/${input.customerId}`);
    return { ok: true, message: `Wallet ${type === "credit" ? "credited" : "debited"}. New balance: ${line.balance}.` };
  } catch (error) {
    if (error instanceof WalletError) return { ok: false, message: error.message };
    throw error;
  }
}
