import { addToCartAction } from "@/app/(site)/store-actions";
import { preflight } from "@/lib/api-v1/handler";
import { done, jsonBody, storeV1 } from "@/lib/api-v1/store";

/** POST /api/v1/cart/add {variant, quantity}. */
export const POST = storeV1(async (request) => {
  const body = await jsonBody(request);
  return done(await addToCartAction(String(body.variant ?? ""), Number(body.quantity) || 1));
});

export const OPTIONS = preflight;
