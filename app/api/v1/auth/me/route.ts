import { profileAction } from "@/app/(site)/account/actions";
import { preflight } from "@/lib/api-v1/handler";
import { jsonBody, storeV1 } from "@/lib/api-v1/store";
import { connectDb } from "@/lib/db";
import { fail, ok } from "@/lib/http/response";
import { walletBalance } from "@/lib/store/wallet";
import { Customer } from "@/models/Customer";

async function profile(id: string) {
  await connectDb();
  const row = await Customer.findById(id).select("name email phone gender date_of_birth marketing_opt_in email_verified_at created_at extra").lean();
  return row && { id, name: row.name, email: row.email ?? "", phone: row.phone, gender: row.gender ?? "", dateOfBirth: row.date_of_birth ?? "", marketing: row.marketing_opt_in, emailVerified: !!row.email_verified_at, memberSince: row.created_at, extra: (row.extra ?? {}) as Record<string, unknown>, wallet: await walletBalance(id) };
}

/** GET /api/v1/auth/me: the signed-in customer. */
export const GET = storeV1(async (_request, _context, { customer }) => ok(await profile(customer!.id)), { signedIn: true });

/** POST /api/v1/auth/me {name, phone, gender, date_of_birth, marketing, current_password, new_password, extra?}: saves the profile. `extra` saves the register fields shown on the profile. */
export const POST = storeV1(
  async (request, _context, { customer }) => {
    const body = await jsonBody(request);
    const form = new FormData();
    for (const name of ["name", "phone", "gender", "date_of_birth", "current_password", "new_password"]) form.set(name, String(body[name] ?? ""));
    if (body.marketing === true) form.set("marketing", "on");
    if (body.extra && typeof body.extra === "object" && !Array.isArray(body.extra)) form.set("extra_json", JSON.stringify(body.extra));
    const result = await profileAction({}, form);
    if (!result.ok) return fail(result.error ?? Object.values(result.fieldErrors ?? {})[0] ?? "Please check your details.", 400, "invalid", result.fieldErrors);
    return ok({ message: result.message, customer: await profile(customer!.id) });
  },
  { signedIn: true },
);

export const OPTIONS = preflight;
