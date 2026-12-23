import { placeOrderAction } from "@/app/(site)/store-actions";
import { preflight } from "@/lib/api-v1/handler";
import { jsonBody, storeV1 } from "@/lib/api-v1/store";
import { fail, ok } from "@/lib/http/response";
import type { AddressInput } from "@/lib/store/orders";

/**
 * POST /api/v1/checkout/place {address_id | address{…}, save_address, notes, method, prepay_via, donation?}.
 * `donation` (0 to 100000) is added to the total when the store allows donations (see checkout/quote `donationsEnabled`).
 * Answers the order number and, for online payments, where to pay: { kind: "redirect", url }
 * (open it in a browser view) or { kind: "razorpay", … } (Razorpay checkout, then /checkout/razorpay).
 */
export const POST = storeV1(
  async (request) => {
    const body = await jsonBody(request);
    const address = (body.address && typeof body.address === "object" ? body.address : {}) as AddressInput;
    const result = await placeOrderAction({ addressId: String(body.address_id ?? ""), address: { ...address, email: "" }, saveAddress: body.save_address === true, notes: String(body.notes ?? ""), method: String(body.method ?? ""), prepayVia: String(body.prepay_via ?? ""), donation: Number(body.donation ?? 0) });
    if (!result.ok) return fail(result.message);
    return ok({ number: result.number, orderId: result.orderId, payment: result.payment });
  },
  { signedIn: true, perMinute: 30 },
);

export const OPTIONS = preflight;
