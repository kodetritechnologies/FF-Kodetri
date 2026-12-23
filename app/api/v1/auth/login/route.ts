import { preflight } from "@/lib/api-v1/handler";
import { jsonBody, storeV1 } from "@/lib/api-v1/store";
import { authFailure, signedInAnswer } from "@/lib/api-v1/store-auth";
import { fail } from "@/lib/http/response";
import { signInWithPassword } from "@/lib/store/customer-auth";

/** POST /api/v1/auth/login {who, password}: email and password sign-in. Returns the token. */
export const POST = storeV1(async (request, _context, { identity }) => {
  const body = await jsonBody(request);
  const who = String(body.who ?? body.email ?? "").trim().slice(0, 150);
  if (!who) return fail("Please enter your email address.");
  try {
    await signInWithPassword(who, String(body.password ?? ""));
    return signedInAnswer(identity);
  } catch (error) {
    return authFailure(error);
  }
});

export const OPTIONS = preflight;
