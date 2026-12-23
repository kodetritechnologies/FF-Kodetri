import { toggleWishlistAction } from "@/app/(site)/store-actions";
import { preflight } from "@/lib/api-v1/handler";
import { done, jsonBody, storeV1 } from "@/lib/api-v1/store";

/** POST /api/v1/wishlist/toggle {product}: saves or removes; answers { saved }. */
export const POST = storeV1(async (request) => done(await toggleWishlistAction(String((await jsonBody(request)).product ?? ""))), { signedIn: true });

export const OPTIONS = preflight;
