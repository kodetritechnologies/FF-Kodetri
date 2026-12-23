import { absolute, preflight } from "@/lib/api-v1/handler";
import { card, storeV1 } from "@/lib/api-v1/store";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { fail, ok } from "@/lib/http/response";
import { listShop } from "@/lib/store/catalog";
import { requestNow } from "@/lib/site/now";
import { Brand } from "@/models/Brand";
import { File } from "@/models/File";

type Ctx = { params: Promise<{ slug: string }> };

/** GET /api/v1/brands/:slug: one brand with its logo and its newest products (?limit=, up to 48). */
export const GET = storeV1(async (request: Request, { params }: Ctx) => {
  const slug = (await params).slug.toLowerCase().slice(0, 120);
  await connectDb();
  const brand = await Brand.findOne({ slug }).lean();
  if (!brand) return fail("Brand not found.", 404, "not_found");
  const logo = brand.featured_image ? await File.findById(brand.featured_image).select("path").lean() : null;
  const limit = Math.min(48, Math.max(1, Number(new URL(request.url).searchParams.get("limit")) || 12));
  const products = await listShop(requestNow(), { brand: slug, limit });
  return ok({ id: String(brand._id), name: brand.name, slug: brand.slug, logo: logo ? absolute(mediaUrl(logo.path)) : null, products: products.items.map(card), total: products.total });
});

export const OPTIONS = preflight;
