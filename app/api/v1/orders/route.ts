import { listOf, paging, preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { orderSummary } from "@/lib/api-v1/store-orders";
import { connectDb } from "@/lib/db";
import { Order, type OrderDoc } from "@/models/Order";

/** GET /api/v1/orders: the customer's orders, newest first. */
export const GET = storeV1(
  async (request, _context, { customer }) => {
    const { page, limit, skip } = paging(request, 20);
    await connectDb();
    const filter = { customer: customer!.id, deleted_at: null };
    const [rows, total] = await Promise.all([Order.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit).select("number total currency status payment_status created_at items.quantity items.image").lean(), Order.countDocuments(filter)]);
    return listOf(rows.map((row) => orderSummary(row as unknown as OrderDoc & { created_at: Date })), page, limit, total);
  },
  { signedIn: true },
);

export const OPTIONS = preflight;
