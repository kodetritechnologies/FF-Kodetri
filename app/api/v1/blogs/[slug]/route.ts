import { isObjectId, preflight, v1 } from "@/lib/api-v1/handler";
import { blogDetail } from "@/lib/api-v1/serialize";
import { connectDb } from "@/lib/db";
import { fail, ok } from "@/lib/http/response";
import { getPublicBlog } from "@/lib/site/content";
import { Blog } from "@/models/Blog";

type Ctx = { params: Promise<{ slug: string }> };

/** GET /api/v1/blogs/<slug or id>: one published post. */
export const GET = v1(async (_request: Request, { params }: Ctx) => {
  let slug = (await params).slug.toLowerCase();
  if (isObjectId(slug)) {
    await connectDb();
    slug = (await Blog.findById(slug).select("slug").lean())?.slug ?? "";
  }
  const blog = slug ? await getPublicBlog(slug, new Date()) : null;
  if (!blog) return fail("Post not found.", 404, "not_found");
  return ok(blogDetail(blog));
});

export const OPTIONS = preflight;
