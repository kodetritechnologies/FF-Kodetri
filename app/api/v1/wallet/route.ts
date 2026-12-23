import { paging, preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { walletBalance } from "@/lib/store/wallet";
import { WalletEntry } from "@/models/WalletEntry";

/** GET /api/v1/wallet: the balance and the wallet lines, newest first. */
export const GET = storeV1(
  async (request, _context, { customer }) => {
    const { page, limit, skip } = paging(request, 30);
    await connectDb();
    const filter = { customer: customer!.id };
    const [balance, rows, total] = await Promise.all([walletBalance(customer!.id), WalletEntry.find(filter).sort({ created_at: -1, _id: -1 }).skip(skip).limit(limit).lean(), WalletEntry.countDocuments(filter)]);
    const items = rows.map((row) => ({ type: row.type, amount: row.amount, balance: row.balance, note: row.note, date: (row as unknown as { created_at: Date }).created_at }));
    return ok({ balance, items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
  },
  { signedIn: true },
);

export const OPTIONS = preflight;
