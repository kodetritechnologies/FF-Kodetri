import { preflight } from "@/lib/api-v1/handler";
import { jsonBody, storeV1 } from "@/lib/api-v1/store";
import { authFailure, signedInAnswer } from "@/lib/api-v1/store-auth";
import { verifyCode } from "@/lib/store/customer-auth";

/** POST /api/v1/auth/verify {who, code}: code sign-in, step 2. Returns the token. */
export const POST = storeV1(async (request, _context, { identity }) => {
  const body = await jsonBody(request);
  try {
    await verifyCode(String(body.who ?? "").trim().slice(0, 150), String(body.code ?? ""));
    return signedInAnswer(identity);
  } catch (error) {
    return authFailure(error);
  }
});

export const OPTIONS = preflight;
