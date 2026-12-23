import { preflight, v1 } from "@/lib/api-v1/handler";
import { fail, ok } from "@/lib/http/response";
import { hydrateScreen } from "@/lib/mobile-app/hydrate";
import { findScreen, screenContent } from "@/lib/mobile-app/screens";
import { APP_SCREENS } from "@/lib/mobile-app/widgets";
import { isStore } from "@/lib/store/site";

/**
 * GET /api/v1/mobile/pages/:slug: one app screen with its visible sections filled in
 * (products, categories, posts, slides, questions, image addresses). A built-in screen
 * nobody built yet answers with no sections.
 */
export const GET = v1(async (_request: Request, { params }: { params: Promise<{ slug: string }> }) => {
  const slug = (await params).slug.toLowerCase();
  const store = await isStore();
  const row = await findScreen(slug);
  const builtin = APP_SCREENS.find((screen) => screen.slug === slug && (store || !screen.storeOnly));
  if (!row && !builtin) return fail("Screen not found.", 404, "not_found");
  const content = await hydrateScreen(await screenContent(row?.content ?? {}), { store });
  return ok({ slug, name: row?.name ?? builtin!.title, builtin: !!builtin, ...content });
});

export const OPTIONS = preflight;
