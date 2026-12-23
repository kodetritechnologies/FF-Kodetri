import { verifyRazorpayAction } from "@/app/(site)/store-actions";
import { preflight } from "@/lib/api-v1/handler";
import { done, jsonBody, storeV1 } from "@/lib/api-v1/store";

/** POST /api/v1/checkout/razorpay {order_id, razorpay_order_id, razorpay_payment_id, razorpay_signature}: confirms a Razorpay payment. */
export const POST = storeV1(
  async (request) => {
    const body = await jsonBody(request);
    return done(await verifyRazorpayAction(String(body.order_id ?? ""), { razorpay_order_id: String(body.razorpay_order_id ?? ""), razorpay_payment_id: String(body.razorpay_payment_id ?? ""), razorpay_signature: String(body.razorpay_signature ?? "") }));
  },
  { signedIn: true },
);

export const OPTIONS = preflight;
