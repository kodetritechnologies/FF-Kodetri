import { cancelMyOrderAction } from "@/app/(site)/account/actions";
import { preflight } from "@/lib/api-v1/handler";
import { done, storeV1 } from "@/lib/api-v1/store";

/** POST /api/v1/orders/:number/cancel: cancels an order that is not paid or shipped yet. */
export const POST = storeV1<{ params: Promise<{ number: string }> }>(async (_request, { params }) => done(await cancelMyOrderAction(decodeURIComponent((await params).number))), { signedIn: true, perMinute: 20 });

export const OPTIONS = preflight;
