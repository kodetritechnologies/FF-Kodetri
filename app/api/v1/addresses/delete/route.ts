import { deleteAddressAction } from "@/app/(site)/account/actions";
import { preflight } from "@/lib/api-v1/handler";
import { done, jsonBody, storeV1 } from "@/lib/api-v1/store";

/** POST /api/v1/addresses/delete {id}. */
export const POST = storeV1(async (request) => done(await deleteAddressAction(String((await jsonBody(request)).id ?? ""))), { signedIn: true });

export const OPTIONS = preflight;
