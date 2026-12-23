import { assertSameOrigin, getClientIp } from "@/lib/http/request";
import { fail, ok, route } from "@/lib/http/response";
import { submitForm } from "@/lib/forms/submit";
import { enforceRateLimit } from "@/lib/security/rate-limit";

/** Receives a Form Builder form from the website. Open to visitors, limited per IP. */
export const POST = route(
  async (request: Request, { params }: { params: Promise<{ slug: string }> }) => {
    assertSameOrigin(request);
    const ip = getClientIp(request.headers);
    await enforceRateLimit({ scope: "form", identifier: ip, max: 10, windowMs: 10 * 60 * 1000 });
    const slug = (await params).slug.toLowerCase();
    if (!/^[a-z0-9-]{1,120}$/.test(slug)) return fail("Form not found.", 404, "not_found");
    const data = await request.formData().catch(() => null);
    if (!data) return fail("The form could not be read. Please try again.", 400);
    const result = await submitForm(slug, data, ip);
    if (!result.ok) return fail(result.message, result.status ?? 400, "invalid", result.errors);
    return ok({ message: result.message });
  },
);
