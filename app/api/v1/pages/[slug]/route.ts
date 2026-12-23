import { isObjectId, preflight, v1 } from "@/lib/api-v1/handler";
import { pageDetail } from "@/lib/api-v1/serialize";
import { connectDb } from "@/lib/db";
import { fail, ok } from "@/lib/http/response";
import { getHomePage, getPublicPage } from "@/lib/site/content";
import { Page } from "@/models/Page";

type Ctx = { params: Promise<{ slug: string }> };

/** GET /api/v1/pages/<slug or id>: one published page ("home" = the homepage). Nested slugs: use %2F. */
export const GET = v1(async (_request: Request, { params }: Ctx) => {
  let slug = decodeURIComponent((await params).slug).toLowerCase();
  const now = new Date();
  if (isObjectId(slug)) {
    await connectDb();
    slug = (await Page.findById(slug).select("slug").lean())?.slug ?? "";
  }
  const page = slug === "home" ? ((await getHomePage(now)) ?? (await getPublicPage(slug, now))) : slug ? await getPublicPage(slug, now) : null;
  if (!page) return fail("Page not found.", 404, "not_found");
  return ok(pageDetail(page));
});

export const OPTIONS = preflight;
