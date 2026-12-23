import type { Metadata } from "next";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { requestNow } from "@/lib/site/now";
import { pageMetadata } from "@/lib/site/seo";
import { getShopProduct } from "@/lib/store/catalog";
import { ProductContent, variantSlug } from "@/components/store/product-page";

type Props = { params: Promise<{ slug: string; variant: string }> };

/** /product/<slug>/<variant>: the product page with one variant chosen (shareable link). */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, variant } = await params;
  const product = await getShopProduct(slug, requestNow());
  const chosen = product?.variants.find((item) => variantSlug(item.name) === variant.toLowerCase());
  if (!product || !chosen) return {};
  return pageMetadata({
    title: `${product.name} (${chosen.name})`,
    metaTitle: product.metaTitle ? `${product.metaTitle} (${chosen.name})` : "",
    description: product.metaDescription || product.shortDescription.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160),
    keywords: product.metaKeywords,
    image: chosen.image ?? product.image,
    path: `/product/${product.slug}/${variantSlug(chosen.name)}`,
    robots: product.robots,
    // The product page is the main address; the variant link points to it.
    canonical: product.canonical || `/product/${product.slug}`,
  });
}

export default function ProductVariantPage(props: Props) {
  return (
    <BuiltinScope>
      <ProductContent {...props} />
    </BuiltinScope>
  );
}
