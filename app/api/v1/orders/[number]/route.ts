import { preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { orderDetail } from "@/lib/api-v1/store-orders";
import { connectDb } from "@/lib/db";
import { fail, ok } from "@/lib/http/response";
import { Order, type OrderDoc } from "@/models/Order";

/** GET /api/v1/orders/:number: one order with lines, totals, payments, address and tracking. */
export const GET = storeV1<{ params: Promise<{ number: string }> }>(
  async (_request, { params }, { customer }) => {
    await connectDb();
    const order = await Order.findOne({ number: decodeURIComponent((await params).number), customer: customer!.id, deleted_at: null }).lean();
    if (!order) return fail("Order not found.", 404, "not_found");
    return ok(orderDetail(order as unknown as OrderDoc & { created_at: Date }));
  },
  { signedIn: true },
);

export const OPTIONS = preflight;
