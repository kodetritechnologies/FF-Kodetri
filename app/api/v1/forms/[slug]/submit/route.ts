import { preflight, v1 } from "@/lib/api-v1/handler";
import { submitForm } from "@/lib/forms/submit";
import { getClientIp } from "@/lib/http/request";
import { fail, ok } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";

type Ctx = { params: Promise<{ slug: string }> };

/** JSON answers → the form data the website's form sends (lists become repeated values). */
function toFormData(body: Record<string, unknown>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(body)) {
    for (const item of Array.isArray(value) ? value : [value]) if (item !== null && item !== undefined) data.append(name, String(item));
  }
  return data;
}

/**
 * POST /api/v1/forms/<slug>/submit: sends a Form Builder form, checked like the website's.
 * JSON ({"name": "..", "services": ["a", "b"]}) or multipart form data (needed for files).
 */
export const POST = v1(async (request: Request, { params }: Ctx) => {
  const ip = getClientIp(request.headers);
  await enforceRateLimit({ scope: "api-form", identifier: ip, max: 30, windowMs: 10 * 60 * 1000 });
  const slug = (await params).slug.toLowerCase();
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return fail("Form not found.", 404, "not_found");
  let data: FormData | null;
  if ((request.headers.get("content-type") ?? "").includes("application/json")) {
    const body = (await request.json().catch(() => null)) as unknown;
    data = body && typeof body === "object" && !Array.isArray(body) ? toFormData(body as Record<string, unknown>) : null;
  } else {
    data = await request.formData().catch(() => null);
  }
  if (!data) return fail("Send the answers as a JSON object or as form data.", 400);
  const result = await submitForm(slug, data, ip);
  if (!result.ok) return fail(result.message, result.status ?? 422, result.errors ? "validation_failed" : "invalid", result.errors);
  return ok({ message: result.message }, { status: 201 });
});

export const OPTIONS = preflight;
