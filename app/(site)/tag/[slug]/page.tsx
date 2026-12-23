import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BlogListingView, pageParam } from "@/components/site/blog-listing";
import { PageTitle } from "@/components/site/page-title";
import { findBlogTag, listPublicBlogs } from "@/lib/site/content";
import { requestNow } from "@/lib/site/now";
import { pageMetadata } from "@/lib/site/seo";
import { BuiltinScope } from "@/components/site/builtin-scope";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const term = await findBlogTag((await params).slug);
  if (!term) return { title: { absolute: "Not found" }, robots: { index: false } };
  return pageMetadata({ title: `Tag: ${term.name}`, path: `/tag/${term.slug}` });
}

/** Published posts in one blog tag. */
async function BlogTagPageContent({ params, searchParams }: Props) {
  const term = await findBlogTag((await params).slug);
  if (!term) notFound();
  const now = requestNow();
  const listing = await listPublicBlogs(now, {
    page: pageParam((await searchParams).page),
    tagId: String(term._id),
  });
  return (
    <>
      <PageTitle title={term.name} trail={[{ href: "/blog", label: "Blog" }]} meta="Tag" />
      <BlogListingView
        listing={listing}
        basePath={`/tag/${term.slug}`}
        now={now}
        empty="No published posts here yet."
      />
    </>
  );
}

/** On a theme website this page is built-in content, so it gets the built-in styles. */
export default function BlogTagPage(props: Props) {
  return (
    <BuiltinScope>
      <BlogTagPageContent {...props} />
    </BuiltinScope>
  );
}
