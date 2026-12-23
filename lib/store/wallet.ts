import "server-only";
import { connectDb } from "@/lib/db";
import { getSite } from "@/lib/site";
import { Customer } from "@/models/Customer";
import { WalletEntry } from "@/models/WalletEntry";

export class WalletError extends Error {}

const round = (value: number) => Math.round(value * 100) / 100;

export interface WalletMove {
  customerId: string;
  type: "credit" | "debit";
  amount: number;
  note: string;
  by: string;
  source?: "admin" | "order" | "refund" | "reversal";
  order?: { id: string; number: string } | null;
}

/**
 * Adds to or takes from a customer's wallet in one atomic step: a debit never takes the balance
 * below zero, even when two happen at the same moment. Returns the line written.
 */
export async function moveWallet(move: WalletMove) {
  await connectDb();
  const amount = round(Number(move.amount));
  if (!Number.isFinite(amount) || amount <= 0) throw new WalletError("Enter an amount more than 0.");
  if (amount > 10_000_000) throw new WalletError("This amount is too large.");
  const filter: Record<string, unknown> = { _id: move.customerId, deleted_at: null };
  if (move.type === "debit") filter.wallet_balance = { $gte: amount };
  const customer = await Customer.findOneAndUpdate(filter, { $inc: { wallet_balance: move.type === "credit" ? amount : -amount } }, { returnDocument: "after" }).select("wallet_balance").lean();
  if (!customer) {
    const exists = await Customer.findOne({ _id: move.customerId, deleted_at: null }).select("wallet_balance").lean();
    if (!exists) throw new WalletError("Customer not found.");
    throw new WalletError(`Not enough in the wallet (balance ${round(exists.wallet_balance ?? 0)}).`);
  }
  const balance = round(customer.wallet_balance ?? 0);
  // Floating point drift is cleaned up so the balance stays at 2 decimals.
  if (balance !== customer.wallet_balance) await Customer.updateOne({ _id: move.customerId }, { $set: { wallet_balance: balance } });
  const site = await getSite();
  const line = new WalletEntry({
    customer: move.customerId,
    type: move.type,
    amount,
    balance,
    note: move.note.slice(0, 300),
    source: move.source ?? "admin",
    order: move.order?.id ?? null,
    order_number: move.order?.number ?? "",
    currency: site?.currency?.code ?? "",
    by: move.by.slice(0, 120),
  });
  await line.save();
  return line;
}

export async function walletBalance(customerId: string): Promise<number> {
  await connectDb();
  return round((await Customer.findById(customerId).select("wallet_balance").lean())?.wallet_balance ?? 0);
}
