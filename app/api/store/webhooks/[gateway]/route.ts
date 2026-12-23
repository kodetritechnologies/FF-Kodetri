import { createHash, timingSafeEqual } from "crypto";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { enabledGateways, verifyRazorpaySignature, verifyStripeSignature } from "@/lib/store/gateways";
import { markPaid } from "@/lib/store/orders";
import { Order } from "@/models/Order";

const logger = createLogger("payments");
const ok = () => new Response("ok");
const refuse = (status = 400) => new Response("refused", { status });

/**
 * Payment providers confirm payments here too, so an order is paid even when the buyer closes
 * the browser before coming back. Every call must carry the provider's signature.
 */
export async function POST(request: Request, { params }: { params: Promise<{ gateway: string }> }) {
  const gateway = (await params).gateway;
  const raw = await request.text();
  if (raw.length > 200_000) return refuse(413);
  const config = (await enabledGateways()).find((item) => item.id === gateway);
  if (!config) return refuse(404);
  await connectDb();
  try {
    if (gateway === "stripe") {
      if (!config.secrets.webhookSecret || !verifyStripeSignature(raw, request.headers.get("stripe-signature") ?? "", config.secrets.webhookSecret)) return refuse(401);
      const event = JSON.parse(raw) as { type?: string; data?: { object?: { id?: string; client_reference_id?: string; payment_status?: string; amount_total?: number } } };
      const session = event.data?.object;
      if (event.type === "checkout.session.completed" && session?.payment_status === "paid" && session.client_reference_id && session.id) await markPaid(session.client_reference_id, "stripe", session.id, (session.amount_total ?? 0) / 100);
      return ok();
    }
    if (gateway === "razorpay") {
      if (!config.secrets.webhook_secret || !verifyRazorpaySignature(raw, request.headers.get("x-razorpay-signature") ?? "", config.secrets.webhook_secret)) return refuse(401);
      const event = JSON.parse(raw) as { event?: string; payload?: { payment?: { entity?: { order_id?: string; amount?: number; status?: string } } } };
      const payment = event.payload?.payment?.entity;
      if ((event.event === "payment.captured" || event.event === "order.paid") && payment?.order_id) {
        const order = await Order.findOne({ "payments.reference": payment.order_id }).select("_id").lean();
        if (order) await markPaid(String(order._id), "razorpay", payment.order_id, (payment.amount ?? 0) / 100);
      }
      return ok();
    }
    if (gateway === "phonepe") {
      const body = JSON.parse(raw) as { response?: string };
      const index = config.values.salt_index || "1";
      const expected = `${createHash("sha256").update(`${body.response ?? ""}${config.secrets.salt_key}`).digest("hex")}###${index}`;
      const header = request.headers.get("x-verify") ?? "";
      if (!body.response || header.length !== expected.length || !timingSafeEqual(Buffer.from(header), Buffer.from(expected))) return refuse(401);
      const result = JSON.parse(Buffer.from(body.response, "base64").toString("utf8")) as { code?: string; data?: { merchantTransactionId?: string; amount?: number } };
      if (result.code === "PAYMENT_SUCCESS" && result.data?.merchantTransactionId) {
        const order = await Order.findOne({ "payments.reference": result.data.merchantTransactionId }).select("_id").lean();
        if (order) await markPaid(String(order._id), "phonepe", result.data.merchantTransactionId, (result.data.amount ?? 0) / 100);
      }
      return ok();
    }
    return refuse(404);
  } catch (error) {
    logger.error("Payment webhook failed", error);
    return refuse(500);
  }
}
