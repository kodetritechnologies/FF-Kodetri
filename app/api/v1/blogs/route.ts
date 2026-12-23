import { listOf, paging, preflight, v1 } from "@/lib/api-v1/handler";
import { blogCard } from "@/lib/api-v1/serialize";
import { fail } from "@/lib/http/response";
import { findBlogCategory, findBlogTag, listPublicBlogs } from "@/lib/site/content";

/** GET /api/v1/blogs: published posts, newest first. ?page=&limit=&category=<slug>&tag=<slug>&featured=1 */
export const GET = v1(async (request: Request) => {
  const { page, limit, params } = paging(request, 9);
  const categorySlug = params.get("category")?.trim();
  const tagSlug = params.get("tag")?.trim();
  const category = categorySlug ? await findBlogCategory(categorySlug) : null;
  if (categorySlug && !category) return fail("Category not found.", 404, "not_found");
  const tag = tagSlug ? await findBlogTag(tagSlug) : null;
  if (tagSlug && !tag) return fail("Tag not found.", 404, "not_found");
  const listing = await listPublicBlogs(new Date(), {
    page,
    limit,
    categoryId: category ? String(category._id) : undefined,
    tagId: tag ? String(tag._id) : undefined,
    featured: ["1", "true"].includes(params.get("featured") ?? ""),
  });
  return listOf(listing.items.map(blogCard), listing.page, limit, listing.total);
});

export const OPTIONS = preflight;
