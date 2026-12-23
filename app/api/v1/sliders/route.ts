import { preflight, v1 } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { siteCached } from "@/lib/site/site-cache";
import { Slider } from "@/models/Slider";

/** GET /api/v1/sliders: every slider (name, slug, number of slides). */
export const GET = v1(async () => {
  const sliders = await siteCached("api:sliders", async () => {
    await connectDb();
    const rows = await Slider.find({ deleted_at: null }).select("name slug view content").sort({ name: 1 }).lean();
    return rows.map((row) => ({ name: row.name, slug: row.slug, view: row.view, slides: row.content?.length ?? 0 }));
  });
  return ok(sliders);
});

export const OPTIONS = preflight;
