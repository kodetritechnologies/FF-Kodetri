import { retryPaymentAction } from "@/app/(site)/store-actions";
import { preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { fail, ok } from "@/lib/http/response";

/** POST /api/v1/orders/:number/pay: starts the online payment again for an unpaid order (same answer as checkout/place). */
export const POST = storeV1<{ params: Promise<{ number: string }> }>(
  async (_request, { params }) => {
    const result = await retryPaymentAction(decodeURIComponent((await params).number));
    return result.ok ? ok({ orderId: result.orderId, payment: result.payment }) : fail(result.message);
  },
  { signedIn: true, perMinute: 20 },
);

export const OPTIONS = preflight;
