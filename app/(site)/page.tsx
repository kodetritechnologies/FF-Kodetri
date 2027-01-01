import type { Metadata } from "next";
import Link from "next/link";
import { BlogCards } from "@/components/site/blog-cards";
import { RichContent } from "@/components/site/content";
import { PageLayout } from "@/components/site/page-layout";
import { getHomePage, listPublicBlogs } from "@/lib/site/content";
import { requestNow } from "@/lib/site/now";
import { pageMetadata } from "@/lib/site/seo";
import { getSite } from "@/lib/site";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { PreviewBar } from "@/components/site/preview-bar";
import { JsonLd, customSchema } from "@/components/site/json-ld";
import { previewLayout } from "@/lib/site/preview";
import { resolveWebsiteContext } from "@/lib/tenant/context";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata(): Promise<Metadata> {
  const ctx = await resolveWebsiteContext();
  if (!ctx || ctx.status === "suspended" || !ctx.adminActive) return {};
  const [home, site] = await Promise.all([getHomePage(requestNow()), getSite()]);
  const isKodetri = ctx.slug === "vyapaar";
  return pageMetadata({
    title: home?.name ?? site?.name ?? "Home",
    metaTitle:
      home?.metaTitle ||
      (isKodetri ? "Kodetri — Online Store Builder for Small Business in India" : site?.name),
    description:
      home?.metaDescription ||
      (isKodetri
        ? "Create a mobile-friendly business website or online store for kirana shops, clinics, gyms, pharmacies, and boutiques with your own domain."
        : undefined),
    keywords: home?.metaKeywords,
    image: home?.image || (isKodetri ? "/images/vyapaar/saas-architecture.webp" : undefined),
    robots: home?.robots,
    path: "/",
    canonical: home?.canonical,
  });
}

/** The homepage: the page marked as homepage, or a simple welcome with the latest posts. */
export default async function HomePage({ searchParams }: Props) {
  const ctx = await resolveWebsiteContext();
  if (!ctx || ctx.status === "suspended" || !ctx.adminActive) return null;
  const now = requestNow();
  if ((await searchParams).preview === "draft") {
    const preview = await previewLayout({ home: true });
    if (preview)
      return (
        <>
          <PreviewBar name={preview.name} isDraft={preview.isDraft} />
          <PageLayout sections={preview.sections} now={now} />
        </>
      );
  }
  const home = await getHomePage(now);
  if (home?.builder)
    return (
      <>
        <JsonLd data={customSchema(home.schema)} />
        <PageLayout sections={home.layout} now={now} />
      </>
    );
  if (home) {
    return (
      <BuiltinScope>
        <JsonLd data={customSchema(home.schema)} />
        <div className="container py-5">
          <RichContent html={home.content} now={now} fields={home.customFields} />
        </div>
      </BuiltinScope>
    );
  }

  const [site, latest] = await Promise.all([getSite(), listPublicBlogs(now, { limit: 6 })]);
  return (
    <BuiltinScope>
      <section className="site-hero">
        <div className="container text-center">
          <h1>{site?.name ?? "Welcome"}</h1>
          <p className="lead mb-0">Welcome to our website.</p>
        </div>
      </section>
      {latest.items.length > 0 ? (
        <div className="container py-5">
          <h2 className="h3 mb-4">Latest posts</h2>
          <BlogCards items={latest.items} />
          <div className="text-center mt-4">
            <Link href="/blog" className="btn btn-outline-primary">
              View all posts
            </Link>
          </div>
        </div>
      ) : null}
    </BuiltinScope>
  );
}
