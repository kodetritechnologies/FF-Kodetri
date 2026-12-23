import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BlogSidebar } from "@/components/site/blog-sidebar";
import { RichContent } from "@/components/site/content";
import { PageTitle } from "@/components/site/page-title";
import { getPublicBlog } from "@/lib/site/content";
import { requestNow } from "@/lib/site/now";
import { pageMetadata } from "@/lib/site/seo";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { JsonLd, breadcrumbList, customSchema } from "@/components/site/json-ld";
import { getSite, getSiteUrl } from "@/lib/site";
import { SIZES, srcSetFor } from "@/lib/media/responsive";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const blog = await getPublicBlog((await params).slug, requestNow());
  if (!blog) return { title: { absolute: "Post not found" }, robots: { index: false } };
  return pageMetadata({
    title: blog.name,
    metaTitle: blog.metaTitle,
    description: blog.metaDescription || blog.excerpt,
    keywords: blog.metaKeywords,
    image: blog.image,
    robots: blog.robots,
    path: `/blog/${blog.slug}`,
    type: "article",
    publishedAt: blog.publishedAt,
    canonical: blog.canonical,
    excerpt: blog.excerpt,
  });
}

async function BlogPostPageContent({ params }: Props) {
  const now = requestNow();
  const blog = await getPublicBlog((await params).slug, now);
  if (!blog) notFound();

  const date = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(blog.publishedAt));

  const [base, site] = await Promise.all([getSiteUrl(), getSite()]);
  const article = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: blog.metaTitle || blog.name,
    description: blog.metaDescription || blog.excerpt,
    datePublished: blog.publishedAt,
    dateModified: blog.updatedAt,
    mainEntityOfPage: `${base}/blog/${blog.slug}`,
    ...(blog.image ? { image: [`${base}${blog.image}`] } : {}),
    author: { "@type": "Organization", name: site?.name ?? "Website" },
    publisher: { "@type": "Organization", name: site?.name ?? "Website" },
    ...(blog.categories[0] ? { articleSection: blog.categories[0].name } : {}),
    ...(blog.tags.length ? { keywords: blog.tags.map((tag) => tag.name).join(", ") } : {}),
  };

  return (
    <>
      <JsonLd data={article} />
      <JsonLd data={breadcrumbList(base, [{ name: "Blog", path: "/blog" }, { name: blog.name, path: `/blog/${blog.slug}` }])} />
      <JsonLd data={customSchema(blog.schema)} />
      <PageTitle
        title={blog.name}
        trail={[{ href: "/blog", label: "Blog" }]}
        meta={
          <>
            <time dateTime={blog.publishedAt}>{date}</time>
            {blog.categories.map((category) => (
              <Link
                key={category.slug}
                href={`/category/${category.slug}`}
                className="badge bg-light text-dark ms-2 text-decoration-none"
              >
                {category.name}
              </Link>
            ))}
          </>
        }
      />
      <div className="container py-5">
        <div className="row g-4 align-items-start">
          <article className="col-lg-8">
            <div className="tourm-card p-4 p-md-4">
              {blog.image ? (
                // eslint-disable-next-line @next/next/no-img-element -- uploaded file served by /media
                <img
                  src={blog.image}
                  srcSet={srcSetFor(blog.image)}
                  sizes={SIZES.content}
                  alt=""
                  className="w-100 rounded-4 mb-4"
                  style={{ maxHeight: 440, objectFit: "cover", display: "block" }}
                  fetchPriority="high"
                />
              ) : null}
              <RichContent html={blog.content} now={now} fields={blog.customFields} />
              {blog.tags.length > 0 ? (
                <div className="mt-4 pt-3 border-top d-flex flex-wrap align-items-center gap-2">
                  <span className="fw-semibold me-1" style={{ color: "#113d48" }}>Tags:</span>
                  {blog.tags.map((tag) => (
                    <Link
                      key={tag.slug}
                      href={`/tag/${tag.slug}`}
                      className="tourm-pill text-decoration-none"
                    >
                      #{tag.name}
                    </Link>
                  ))}
                </div>
              ) : null}
              <div className="mt-4">
                <Link href="/blog" className="th-btn style4">
                  <i className="bi bi-arrow-left" aria-hidden="true" /> Back to all posts
                </Link>
              </div>
            </div>
          </article>
          <div className="col-lg-4">
            <BlogSidebar now={now} />
          </div>
        </div>
      </div>
    </>
  );
}

/** On a theme website this page is built-in content, so it gets the built-in styles. */
export default function BlogPostPage(props: Props) {
  return (
    <BuiltinScope>
      <BlogPostPageContent {...props} />
    </BuiltinScope>
  );
}
