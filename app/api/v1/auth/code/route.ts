import { preflight } from "@/lib/api-v1/handler";
import { jsonBody, storeV1 } from "@/lib/api-v1/store";
import { authFailure } from "@/lib/api-v1/store-auth";
import { fail, ok } from "@/lib/http/response";
import { requestCode } from "@/lib/store/customer-auth";

/** POST /api/v1/auth/code {who}: sends a sign-in code by email or SMS (same answer for unknown accounts). */
export const POST = storeV1(async (request) => {
  const who = String((await jsonBody(request)).who ?? "").trim().slice(0, 150);
  if (!who) return fail("Please enter your email address or mobile number.");
  try {
    await requestCode(who);
    return ok({ message: "If an account exists, a 6-digit code is on its way." });
  } catch (error) {
    return authFailure(error);
  }
});

export const OPTIONS = preflight;
