import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogListingView, pageParam } from "@/components/site/blog-listing";
import { PageTitle } from "@/components/site/page-title";
import { findBlogCategory, listPublicBlogs } from "@/lib/site/content";
import { requestNow } from "@/lib/site/now";
import { pageMetadata } from "@/lib/site/seo";
import { BuiltinScope } from "@/components/site/builtin-scope";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const term = await findBlogCategory((await params).slug);
  if (!term) return { title: { absolute: "Not found" }, robots: { index: false } };
  return pageMetadata({ title: `Category: ${term.name}`, path: `/category/${term.slug}` });
}

/** Published posts in one blog category. */
async function BlogCategoryPageContent({ params, searchParams }: Props) {
  const term = await findBlogCategory((await params).slug);
  if (!term) notFound();
  const now = requestNow();
  const listing = await listPublicBlogs(now, {
    page: pageParam((await searchParams).page),
    categoryId: String(term._id),
  });
  return (
    <>
      <PageTitle title={term.name} trail={[{ href: "/blog", label: "Blog" }]} meta="Category" />
      <BlogListingView
        listing={listing}
        basePath={`/category/${term.slug}`}
        now={now}
        activeCategory={term.slug}
        empty="No published posts here yet."
      />
    </>
  );
}

/** On a theme website this page is built-in content, so it gets the built-in styles. */
export default function BlogCategoryPage(props: Props) {
  return (
    <BuiltinScope>
      <BlogCategoryPageContent {...props} />
    </BuiltinScope>
  );
}
