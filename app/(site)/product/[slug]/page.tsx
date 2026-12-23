import type { Metadata } from "next";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { ProductContent, type ProductPageProps } from "@/components/store/product-page";
import { requestNow } from "@/lib/site/now";
import { pageMetadata } from "@/lib/site/seo";
import { getShopProduct } from "@/lib/store/catalog";

type Props = ProductPageProps;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const product = await getShopProduct((await params).slug, requestNow());
  if (!product) return {};
  return pageMetadata({
    title: product.name,
    metaTitle: product.metaTitle,
    description: product.metaDescription || product.shortDescription.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 160),
    keywords: product.metaKeywords,
    image: product.image,
    path: `/product/${product.slug}`,
    robots: product.robots,
    canonical: product.canonical,
  });
}

export default function ProductPage(props: Props) {
  return (
    <BuiltinScope>
      <ProductContent {...props} />
    </BuiltinScope>
  );
}
