import { applyCouponAction } from "@/app/(site)/store-actions";
import { preflight } from "@/lib/api-v1/handler";
import { done, jsonBody, storeV1 } from "@/lib/api-v1/store";

/** POST /api/v1/cart/coupon {code}: an empty code removes the coupon. */
export const POST = storeV1(async (request) => done(await applyCouponAction(String((await jsonBody(request)).code ?? ""))));

export const OPTIONS = preflight;
