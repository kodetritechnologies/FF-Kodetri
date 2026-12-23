import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { blogCategories, recentTags, tagsByIds } from "@/lib/cms/blogs";
import { imageUrls, toDateInput } from "@/lib/cms/pages";
import { countRevisions } from "@/lib/cms/revisions";
import { connectDb } from "@/lib/db";
import { customFieldView } from "@/lib/custom-fields/server";
import { can } from "@/lib/permissions";
import { getSite, getSiteUrl } from "@/lib/site";
import { Blog } from "@/models/Blog";
import { BlogForm, type BlogFormValues } from "./blog-form";

const MESSAGES: Record<string, string> = {
  created: "Blog created successfully!",
  updated: "Blog updated successfully!",
  revision_restored: "Revision restored successfully",
};

function todayIn(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

/** The create screen (no id) and the edit screen of a blog post. */
export async function BlogScreen({
  id,
  searchParams,
}: {
  id?: string;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("Blog", id ? "update" : "create");
  if (id && !/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const blog = id ? await Blog.findOne({ _id: id, deleted_at: null }).lean() : null;
  if (id && !blog) notFound();

  const [categories, suggestions, tags, images, revisions, site, siteUrl] = await Promise.all([
    blogCategories(),
    recentTags(),
    tagsByIds(blog?.tags ?? []),
    imageUrls([blog?.featured_image]),
    id ? countRevisions("Blog", id) : 0,
    getSite(),
    getSiteUrl(),
  ]);
  const imageId = blog?.featured_image ? String(blog.featured_image) : "";
  const imageUrl = images.get(imageId);

  const values: BlogFormValues = {
    id: id ?? "",
    name: blog?.name ?? "",
    slug: blog?.slug ?? "",
    content: blog?.content ?? "",
    metaTitle: blog?.meta_title ?? "",
    metaKeywords: blog?.meta_keywords ?? "",
    metaDescription: blog?.meta_description ?? "",
    focusKeyword: blog?.focus_keyword ?? "",
    robots: blog?.robots_meta || "index, follow",
    canonical: blog?.canonical_url ?? "",
    schema: blog?.schema_markup ?? "",
    publishedAt: toDateInput(blog?.published_at),
    featured: blog?.featured ?? false,
    categories: (blog?.categories ?? []).map(String),
    tags,
    featuredImage: imageUrl ? { id: imageId, url: imageUrl } : null,
  };
  const canCreate = can(admin.access, "Blog", "create");
  const customFields = await customFieldView("blog", blog ? ((blog.custom_fields ?? {}) as Record<string, unknown>) : null);

  return (
    <>
      <ModuleBar
        label={id ? "Edit Blog" : "Create Blog"}
        items={[
          ...(canCreate ? [{ href: "/admin/blogs/create", label: "Create Blogs", icon: "pencil" }] : []),
          { href: "/admin/blogs", label: "All Blogs", icon: "list" },
          { href: "/admin/blogs/trash", label: "Trash Blogs", icon: "trash" },
        ]}
      />
      <Flash params={await searchParams} messages={MESSAGES} />
      <BlogForm
        values={values}
        categories={categories}
        tagSuggestions={suggestions}
        canAddCategory={can(admin.access, "Category", "create")}
        siteName={site?.name ?? "Website"}
        siteUrl={siteUrl}
        revisions={revisions}
        today={todayIn(site?.timezone ?? "UTC")}
        fileAccess={{
          canUpload: can(admin.access, "File", "create"),
          canDelete: can(admin.access, "File", "delete"),
          siteUrl,
        }}
        customFields={customFields}
      />
    </>
  );
}
