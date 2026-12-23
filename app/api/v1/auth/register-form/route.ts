import { preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { ok } from "@/lib/http/response";
import { getRegisterFields } from "@/lib/store/register-form";

/** GET /api/v1/auth/register-form: the extra fields to ask at sign-up. Send the answers as `extra: {key: value}` (checkboxes: an array, single checkbox: true/false). */
export const GET = storeV1(async () => ok({ fields: await getRegisterFields() }));

export const OPTIONS = preflight;
