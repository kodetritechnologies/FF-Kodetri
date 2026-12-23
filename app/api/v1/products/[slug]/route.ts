import { absolute, preflight } from "@/lib/api-v1/handler";
import { card, storeV1 } from "@/lib/api-v1/store";
import { connectDb } from "@/lib/db";
import { fail, ok } from "@/lib/http/response";
import { getShopProduct } from "@/lib/store/catalog";
import { requestNow } from "@/lib/site/now";
import { Wishlist } from "@/models/Wishlist";

/** GET /api/v1/products/:slug: one product with variants, gallery and related products. */
export const GET = storeV1<{ params: Promise<{ slug: string }> }>(async (_request, { params }, { customer }) => {
  const product = await getShopProduct((await params).slug, requestNow());
  if (!product) return fail("Product not found.", 404, "not_found");
  let saved = false;
  if (customer) {
    await connectDb();
    saved = !!(await Wishlist.exists({ customer: customer.id, "items.product": product.id }));
  }
  return ok({
    ...card(product),
    shortDescription: product.shortDescription,
    description: product.description,
    gallery: product.gallery.map((url) => absolute(url)),
    attributes: product.attributes,
    variants: product.variants.map((variant) => ({ ...variant, image: absolute(variant.image) })),
    categories: product.categories,
    isDigital: product.isDigital,
    related: product.related.map(card),
    inWishlist: saved,
  });
});

export const OPTIONS = preflight;
