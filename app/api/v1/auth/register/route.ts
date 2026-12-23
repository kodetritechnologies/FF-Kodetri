import { preflight } from "@/lib/api-v1/handler";
import { jsonBody, storeV1 } from "@/lib/api-v1/store";
import { authFailure, signedInAnswer } from "@/lib/api-v1/store-auth";
import { ok } from "@/lib/http/response";
import { plainText } from "@/lib/security/sanitize";
import { registerCustomer } from "@/lib/store/customer-auth";

/** POST /api/v1/auth/register {name, email, phone, password, marketing, extra: {key: value}}. Password stores sign in at once; code stores send a code. */
export const POST = storeV1(async (request, _context, { identity }) => {
  const body = await jsonBody(request);
  try {
    const result = await registerCustomer({ name: plainText(String(body.name ?? "")), email: String(body.email ?? ""), phone: String(body.phone ?? ""), password: String(body.password ?? ""), marketing: body.marketing === true, extra: body.extra ?? {} });
    if (result.next === "code") return ok({ next: "code", who: result.who, message: "We sent you a 6-digit code. Enter it to finish." });
    return signedInAnswer(identity);
  } catch (error) {
    return authFailure(error);
  }
});

export const OPTIONS = preflight;
