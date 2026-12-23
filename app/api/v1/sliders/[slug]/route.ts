import { absolute, preflight, v1 } from "@/lib/api-v1/handler";
import { fail, ok } from "@/lib/http/response";
import { getSlider } from "@/lib/site/content";

type Ctx = { params: Promise<{ slug: string }> };

/** GET /api/v1/sliders/<slug>: the slides in order. */
export const GET = v1(async (_request: Request, { params }: Ctx) => {
  const slider = await getSlider((await params).slug);
  if (!slider) return fail("Slider not found.", 404, "not_found");
  return ok({ ...slider, slug: (await params).slug.toLowerCase(), slides: slider.slides.map((slide) => ({ ...slide, image: absolute(slide.image) })) });
});

export const OPTIONS = preflight;
