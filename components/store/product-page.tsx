import Link from "next/link";
import { notFound } from "next/navigation";
import { JsonLd, breadcrumbList, customSchema } from "@/components/site/json-ld";
import { PageTitle } from "@/components/site/page-title";
import { ProductBuy } from "@/components/store/product-buy";
import { ProductCards } from "@/components/store/product-cards";
import { connectDb } from "@/lib/db";
import { getSiteUrl } from "@/lib/site";
import { richText } from "@/lib/security/sanitize";
import { requestNow } from "@/lib/site/now";
import { getShopProduct } from "@/lib/store/catalog";
import { currentCustomer } from "@/lib/store/customer-auth";
import { requireStore } from "@/lib/store/site";
import { Wishlist } from "@/models/Wishlist";

export type ProductPageProps = { params: Promise<{ slug: string; variant?: string }> };

/** "Red / M" → "red-m": the part of a variant's own address after the product's. */
export function variantSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export async function ProductContent({ params }: ProductPageProps) {
  const store = await requireStore();
  const { slug, variant: wantedVariant } = await params;
  const product = await getShopProduct(slug, requestNow());
  if (!product) notFound();
  // /product/<slug>/<variant>: that variant chosen already.
  const preset = wantedVariant ? product.variants.find((item) => variantSlug(item.name) === wantedVariant.toLowerCase()) : undefined;
  if (wantedVariant && !preset) notFound();
  const customer = await currentCustomer();
  let saved = false;
  if (customer) {
    await connectDb();
    saved = !!(await Wishlist.exists({ customer: customer.id, "items.product": product.id }));
  }
  const base = await getSiteUrl();
  const images = [...(product.image ? [product.image] : []), ...product.gallery];
  const offers = product.variants.map((variant) => ({
    "@type": "Offer",
    price: variant.price.toFixed(2),
    priceCurrency: store.code || undefined,
    sku: variant.sku || undefined,
    availability: variant.stock === null || variant.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    url: product.variable ? `${base}/product/${product.slug}/${variantSlug(variant.name)}` : `${base}/product/${product.slug}`,
  }));
  return (
    <>
      <PageTitle title={product.name} trail={[{ href: "/shop", label: "Shop" }, ...(product.categories[0] ? [{ href: `/shop?category=${product.categories[0].slug}`, label: product.categories[0].name }] : [])]} />
      <JsonLd data={{ "@context": "https://schema.org", "@type": "Product", name: product.name, image: images.map((url) => (url.startsWith("http") ? url : `${base}${url}`)), description: product.metaDescription || undefined, brand: product.brand ? { "@type": "Brand", name: product.brand } : undefined, offers }} />
      <JsonLd data={breadcrumbList(base, [{ name: "Shop", path: "/shop" }, { name: product.name, path: `/product/${product.slug}` }])} />
      <JsonLd data={customSchema(product.schema)} />
      <div className="container py-4">
        <ProductBuy
          product={{ id: product.id, name: product.name, brand: product.brand, brandSlug: product.brandSlug, images, attributes: product.attributes, variants: product.variants, variable: product.variable, isDigital: product.isDigital, shortDescription: richText(product.shortDescription) }}
          symbol={store.symbol}
          signedIn={!!customer}
          saved={saved}
          initialChoice={preset?.options}
        />
        {product.description ? (
          <section className="mt-5">
            <h2 className="h4">Description</h2>
            <div className="site-prose" dangerouslySetInnerHTML={{ __html: richText(product.description) }} />
          </section>
        ) : null}
        {product.categories.length ? (
          <div className="mt-3 small">
            Categories:{" "}
            {product.categories.map((category, index) => (
              <span key={category.slug}>
                {index ? ", " : ""}
                <Link href={`/shop?category=${category.slug}`}>{category.name}</Link>
              </span>
            ))}
          </div>
        ) : null}
        {product.related.length ? (
          <section className="mt-5">
            <h2 className="h4 mb-3">You may also like</h2>
            <ProductCards items={product.related} symbol={store.symbol} columns={4} />
          </section>
        ) : null}
      </div>
    </>
  );
}

