import { preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { ok } from "@/lib/http/response";
import { signOutCustomer } from "@/lib/store/customer-auth";

/** POST /api/v1/auth/logout: ends this app's session. */
export const POST = storeV1(async () => {
  await signOutCustomer();
  return ok({ message: "Signed out." });
});

export const OPTIONS = preflight;
