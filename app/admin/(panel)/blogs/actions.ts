"use server";

import { resolveTags } from "@/lib/cms/taxonomy";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { BLOG_REVISION_FIELDS } from "@/lib/cms/blogs";
import { parseDateInput } from "@/lib/cms/pages";
import type { RecordActionResult } from "@/lib/cms/record-actions";
import { recordRevision, restoreRevision } from "@/lib/cms/revisions";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { readCustomFields } from "@/lib/custom-fields/server";
import { readAdvancedSeo } from "@/lib/cms/seo-input";
import { plainText, richText } from "@/lib/security/sanitize";
import { Blog } from "@/models/Blog";
import { Category } from "@/models/Category";
import { File } from "@/models/File";

const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);
const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");


const blogSchema = z.object({
  name: z.string().trim().min(1, "Blog title cannot be empty.").max(200, "Use at most 200 characters"),
  slug: z.string().trim().max(100, "Use at most 100 characters"),
  meta_title: z.string().trim().max(200, "Use at most 200 characters"),
  meta_keywords: z.string().trim().max(200, "Use at most 200 characters"),
  meta_description: z.string().trim().max(300, "Use at most 300 characters"),
  featured_image: z.string().refine((value) => value === "" || isId(value), "Pick an image"),
});

export async function saveBlogAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = text(formData, "id");
  const actor = await authorize("Blog", id ? "update" : "create");
  if (!actor) return { error: `You do not have permission to ${id ? "edit" : "create"} blogs.` };
  if (id && !isId(id)) return { error: "Blog not found" };

  const parsed = blogSchema.safeParse({
    name: text(formData, "name"),
    slug: text(formData, "slug"),
    meta_title: text(formData, "meta_title"),
    meta_keywords: text(formData, "meta_keywords"),
    meta_description: text(formData, "meta_description"),
    featured_image: text(formData, "featured_image"),
  });
  const fieldErrors: Record<string, string> = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
  }

  const content = richText(text(formData, "content"));
  if (!content.replace(/<[^>]*>/g, "").trim() && !/<img/i.test(content)) {
    fieldErrors.content = "Blog content cannot be empty.";
  }
  const publishedAt = parseDateInput(text(formData, "published_at"));
  if (publishedAt === undefined) fieldErrors.published_at = "Enter a valid date";
  if (!parsed.success || Object.keys(fieldErrors).length > 0) return { fieldErrors };
  const data = parsed.data;

  const name = plainText(data.name);
  if (!name) return { fieldErrors: { name: "Blog title cannot be empty." } };

  await connectDb();
  const before = id ? await Blog.findOne({ _id: id, deleted_at: null }).lean() : null;
  if (id && !before) return { error: "Blog not found" };

  const wanted = toSlug(data.slug || name);
  if (!wanted) return { fieldErrors: { slug: "Slug cannot be empty." } };
  const slug = await uniqueSlug(Blog, wanted, id || undefined);

  if (data.featured_image && !(await File.exists({ _id: data.featured_image }))) {
    return { fieldErrors: { featured_image: "That image no longer exists. Upload it again." } };
  }

  const categoryIds = [...new Set(formData.getAll("categories").map(String).filter(isId))];
  const categories = categoryIds.length
    ? (await Category.find({ _id: { $in: categoryIds }, type: "blog" }).select("_id").lean()).map((row) => String(row._id))
    : [];
  const custom = await readCustomFields("blog", formData, (before?.custom_fields ?? {}) as Record<string, unknown>);
  const advanced = readAdvancedSeo(formData);
  if (Object.keys(custom.errors).length > 0 || Object.keys(advanced.errors).length > 0) return { fieldErrors: { ...custom.errors, ...advanced.errors } };
  const tags = await resolveTags("blog", formData.getAll("tags").map(String));

  const values = {
    name,
    slug,
    content,
    categories,
    tags,
    meta_title: plainText(data.meta_title),
    meta_keywords: plainText(data.meta_keywords),
    meta_description: plainText(data.meta_description),
    ...advanced.values,
    featured_image: data.featured_image || null,
    featured: formData.get("featured") === "on",
    published_at: publishedAt,
    custom_fields: custom.values,
  };

  let blogId = id;
  if (before) {
    await Blog.updateOne({ _id: id }, { $set: values }, { runValidators: true });
    const after = await Blog.findById(id).lean();
    await recordRevision({
      modelName: "Blog",
      documentId: id,
      before,
      after: after ?? {},
      fields: BLOG_REVISION_FIELDS,
      actor: { id: actor.id, name: actor.name },
    });
  } else {
    blogId = String((await new Blog(values).save())._id);
  }

  await logActivity({
    module: "Blog",
    action: before ? "updated" : "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: blogId,
    summary: `Blog "${name}" ${before ? "updated" : "created"}`,
  });
  revalidatePath("/admin/blogs", "layout");
  redirect(`/admin/blogs/${blogId}/edit?notice=${before ? "updated" : "created"}`);
}

export async function restoreBlogRevisionAction(blogId: string, revisionId: string): Promise<RecordActionResult> {
  const actor = await authorize("Blog", "update");
  if (!actor) return { ok: false, message: "You do not have permission to restore revisions." };
  if (!isId(String(blogId)) || !isId(String(revisionId))) return { ok: false, message: "Revision not found" };

  const restored = await restoreRevision({
    modelName: "Blog",
    model: Blog,
    documentId: blogId,
    revisionId,
    fields: BLOG_REVISION_FIELDS,
    actor: { id: actor.id, name: actor.name },
  });
  if (!restored) return { ok: false, message: "This revision could not be restored." };

  await logActivity({
    module: "Blog",
    action: "revision_restored",
    actorId: actor.id,
    actorName: actor.name,
    targetId: blogId,
    summary: "Blog revision restored",
  });
  revalidatePath("/admin/blogs", "layout");
  redirect(`/admin/blogs/${blogId}/edit?notice=revision_restored`);
}
