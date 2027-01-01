import type { Metadata } from "next";
import { BlogListingView, pageParam } from "@/components/site/blog-listing";
import { PageTitle } from "@/components/site/page-title";
import { listPublicBlogs } from "@/lib/site/content";
import { requestNow } from "@/lib/site/now";
import { pageMetadata } from "@/lib/site/seo";
import { BuiltinScope } from "@/components/site/builtin-scope";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const page = pageParam((await searchParams).page);
  return pageMetadata({
    title: page > 1 ? `Blog — page ${page}` : "Blog",
    description: "Practical articles and updates for business owners building websites and online stores.",
    path: page > 1 ? `/blog?page=${page}` : "/blog",
  });
}

async function BlogIndexPageContent({ searchParams }: Props) {
  const now = requestNow();
  const listing = await listPublicBlogs(now, { page: pageParam((await searchParams).page) });
  return (
    <>
      <PageTitle title="Blog" />
      <BlogListingView listing={listing} basePath="/blog" now={now} />
    </>
  );
}

/** On a theme website this page is built-in content, so it gets the built-in styles. */
export default function BlogIndexPage(props: Props) {
  return (
    <BuiltinScope>
      <BlogIndexPageContent {...props} />
    </BuiltinScope>
  );
}
