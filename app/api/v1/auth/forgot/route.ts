import { preflight } from "@/lib/api-v1/handler";
import { jsonBody, storeV1 } from "@/lib/api-v1/store";
import { authFailure } from "@/lib/api-v1/store-auth";
import { fail, ok } from "@/lib/http/response";
import { requestPasswordReset } from "@/lib/store/customer-auth";

/** POST /api/v1/auth/forgot {email}: emails a reset link (opens on the website). */
export const POST = storeV1(async (request) => {
  const email = String((await jsonBody(request)).email ?? "").trim().slice(0, 150);
  if (!email.includes("@")) return fail("Please enter your email address.");
  try {
    await requestPasswordReset(email);
    return ok({ message: "If an account exists, we emailed a link to choose a new password." });
  } catch (error) {
    return authFailure(error);
  }
});

export const OPTIONS = preflight;
