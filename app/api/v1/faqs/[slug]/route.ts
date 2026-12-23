import { preflight, v1 } from "@/lib/api-v1/handler";
import { fail, ok } from "@/lib/http/response";
import { getFaq } from "@/lib/site/content";

type Ctx = { params: Promise<{ slug: string }> };

/** GET /api/v1/faqs/<slug>: one FAQ. */
export const GET = v1(async (_request: Request, { params }: Ctx) => {
  const faq = await getFaq((await params).slug);
  if (!faq) return fail("FAQ not found.", 404, "not_found");
  return ok(faq);
});

export const OPTIONS = preflight;
