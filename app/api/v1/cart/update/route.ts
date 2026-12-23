import { setQuantityAction } from "@/app/(site)/store-actions";
import { preflight } from "@/lib/api-v1/handler";
import { done, jsonBody, storeV1 } from "@/lib/api-v1/store";

/** POST /api/v1/cart/update {variant, quantity}: 0 removes the line. */
export const POST = storeV1(async (request) => {
  const body = await jsonBody(request);
  return done(await setQuantityAction(String(body.variant ?? ""), Number(body.quantity)));
});

export const OPTIONS = preflight;
