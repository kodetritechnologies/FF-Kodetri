"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { PAGE_REVISION_FIELDS, parseDateInput } from "@/lib/cms/pages";
import type { RecordActionResult } from "@/lib/cms/record-actions";
import { recordRevision, restoreRevision } from "@/lib/cms/revisions";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { readCustomFields } from "@/lib/custom-fields/server";
import { readAdvancedSeo } from "@/lib/cms/seo-input";
import { plainText, richText } from "@/lib/security/sanitize";
import { File } from "@/models/File";
import { Page } from "@/models/Page";
import { Status } from "@/models/Status";

const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);
const text = (formData: FormData, name: string) => String(formData.get(name) ?? "");

/** Top-level paths the app itself uses; a page cannot take them over. */
const RESERVED = [
  "admin",
  "api",
  "install",
  "media",
  "_next",
  "blog",
  "faq",
  "category",
  "tag",
  "sitemap.xml",
  "robots.txt",
];

async function defaultStatusId(slug: "draft" | "published") {
  const status =
    (await Status.findOne({ group: "content", slug }).lean()) ??
    (await Status.findOne({ group: "content" }).sort({ sort_order: 1 }).lean());
  return status?._id ?? null;
}

const createSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Please enter a page title before creating.")
    .max(200, "Use at most 200 characters"),
});

/** Quick create: only a title is asked; the page starts as a draft and opens in the edit screen. */
export async function createPageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await authorize("Page", "create");
  if (!actor) return { error: "You do not have permission to create pages." };

  const parsed = createSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success) return { fieldErrors: { name: parsed.error.issues[0].message } };

  const name = plainText(parsed.data.name);
  if (!name) return { fieldErrors: { name: "Please enter a page title before creating." } };

  await connectDb();
  const status = await defaultStatusId("draft");
  if (!status) return { error: "No page status exists. Add one under Master → Status first." };

  let base = toSlug(name, true);
  if (RESERVED.includes(base.split("/")[0])) base = `${base}-page`;
  const page = await new Page({
    name,
    slug: await uniqueSlug(Page, base || "page"),
    status,
  }).save();

  await logActivity({
    module: "Page",
    action: "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(page._id),
    summary: `Page "${name}" created`,
  });
  revalidatePath("/admin/pages");
  // New pages open straight in the visual editor.
  redirect(`/admin/builder/${String(page._id)}`);
}

const updateSchema = z.object({
  name: z.string().trim().min(1, "Page title is required").max(200, "Use at most 200 characters"),
  slug: z.string().trim().max(100, "Use at most 100 characters"),
  meta_title: z.string().trim().max(200, "Use at most 200 characters"),
  meta_keywords: z.string().trim().max(200, "Use at most 200 characters"),
  meta_description: z.string().trim().max(300, "Use at most 300 characters"),
  template: z.string().trim().max(60),
  status: z.string().refine(isId, "Pick a status"),
  featured_image: z.string().refine((value) => value === "" || isId(value), "Pick an image"),
});

export async function updatePageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const actor = await authorize("Page", "update");
  if (!actor) return { error: "You do not have permission to edit pages." };

  const id = text(formData, "id");
  if (!isId(id)) return { error: "Page not found" };

  const parsed = updateSchema.safeParse({
    name: text(formData, "name"),
    slug: text(formData, "slug"),
    meta_title: text(formData, "meta_title"),
    meta_keywords: text(formData, "meta_keywords"),
    meta_description: text(formData, "meta_description"),
    template: text(formData, "template"),
    status: text(formData, "status"),
    featured_image: text(formData, "featured_image"),
  });
  if (!parsed.success) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of parsed.error.issues) fieldErrors[String(issue.path[0])] ??= issue.message;
    return { fieldErrors };
  }
  const data = parsed.data;

  const publishedAt = parseDateInput(text(formData, "published_at"));
  if (publishedAt === undefined) return { fieldErrors: { published_at: "Enter a valid date" } };

  await connectDb();
  const before = await Page.findOne({ _id: id, deleted_at: null }).lean();
  if (!before) return { error: "Page not found" };

  const name = plainText(data.name);
  if (!name) return { fieldErrors: { name: "Page title is required" } };
  const custom = await readCustomFields("pages", formData, (before.custom_fields ?? {}) as Record<string, unknown>);
  const advanced = readAdvancedSeo(formData);
  if (Object.keys(custom.errors).length > 0 || Object.keys(advanced.errors).length > 0) return { fieldErrors: { ...custom.errors, ...advanced.errors } };

  // An empty slug box means "make one from the title".
  const wanted = toSlug(data.slug || name, true);
  if (!wanted) return { fieldErrors: { slug: "Use letters, numbers, - and / in the slug" } };
  if (RESERVED.includes(wanted.split("/")[0])) {
    return {
      fieldErrors: {
        slug: `"/${wanted.split("/")[0]}" is used by the system. Choose another slug.`,
      },
    };
  }
  const slug = await uniqueSlug(Page, wanted, id);

  if (!(await Status.exists({ _id: data.status, group: "content" }))) {
    return { fieldErrors: { status: "Pick a status" } };
  }
  if (data.featured_image && !(await File.exists({ _id: data.featured_image }))) {
    return { fieldErrors: { featured_image: "That image no longer exists. Upload it again." } };
  }

  await Page.updateOne(
    { _id: id },
    {
      $set: {
        name,
        slug,
        content: richText(text(formData, "content")),
        // Saved from the grid editor: the website shows this content (the visual layout is kept).
        ...(formData.get("editor_mode") === "grid" ? { builder: false } : {}),
        meta_title: plainText(data.meta_title),
        meta_keywords: plainText(data.meta_keywords),
        meta_description: plainText(data.meta_description),
        ...advanced.values,
        template: plainText(data.template) || "default",
        status: data.status,
        featured_image: data.featured_image || null,
        published_at: publishedAt,
        is_homepage: formData.get("is_homepage") === "on",
        custom_fields: custom.values,
      },
    },
    { runValidators: true },
  );
  // Only one page can be the homepage.
  if (formData.get("is_homepage") === "on") {
    await Page.updateMany(
      { _id: { $ne: id }, is_homepage: true },
      { $set: { is_homepage: false } },
    );
  }

  const after = await Page.findById(id).lean();
  await recordRevision({
    modelName: "Page",
    documentId: id,
    before,
    after: after ?? {},
    fields: PAGE_REVISION_FIELDS,
    actor: { id: actor.id, name: actor.name },
  });
  await logActivity({
    module: "Page",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    targetId: id,
    summary: `Page "${name}" updated`,
  });
  revalidatePath("/admin/pages", "layout");
  revalidatePath(before.is_homepage ? "/" : `/${slug}`);
  redirect(
    `/admin/pages/${id}/edit?notice=${before.builder && formData.get("editor_mode") === "grid" ? "grid_editor" : "updated"}`,
  );
}

/** Copies a page as a new unpublished draft named "<name> (Copy)". */
export async function duplicatePageAction(id: string): Promise<RecordActionResult> {
  const actor = await authorize("Page", "create");
  if (!actor) return { ok: false, message: "You do not have permission to duplicate pages." };
  if (!isId(String(id))) return { ok: false, message: "Page not found" };

  await connectDb();
  const source = await Page.findOne({ _id: id, deleted_at: null }).lean();
  if (!source) return { ok: false, message: "Page not found" };

  const name = `${source.name} (Copy)`.slice(0, 200);
  const copy = await new Page({
    name,
    slug: await uniqueSlug(Page, toSlug(name, true)),
    content: source.content,
    meta_title: source.meta_title,
    meta_keywords: source.meta_keywords,
    meta_description: source.meta_description,
    robots_meta: source.robots_meta,
    featured_image: source.featured_image,
    template: source.template,
    // A copy never goes live by accident.
    status: (await defaultStatusId("draft")) ?? source.status,
    published_at: null,
    is_homepage: false,
  }).save();

  await logActivity({
    module: "Page",
    action: "duplicated",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(copy._id),
    summary: `Page duplicated as "${name}"`,
  });
  revalidatePath("/admin/pages");
  return { ok: true, message: `Page duplicated as "${name}"` };
}

export async function restorePageRevisionAction(
  pageId: string,
  revisionId: string,
): Promise<RecordActionResult> {
  const actor = await authorize("Page", "update");
  if (!actor) return { ok: false, message: "You do not have permission to restore revisions." };
  if (!isId(String(pageId)) || !isId(String(revisionId)))
    return { ok: false, message: "Revision not found" };

  const restored = await restoreRevision({
    modelName: "Page",
    model: Page,
    documentId: pageId,
    revisionId,
    fields: PAGE_REVISION_FIELDS,
    actor: { id: actor.id, name: actor.name },
  });
  if (!restored) return { ok: false, message: "This revision could not be restored." };

  await logActivity({
    module: "Page",
    action: "revision_restored",
    actorId: actor.id,
    actorName: actor.name,
    targetId: pageId,
    summary: "Page revision restored",
  });
  revalidatePath("/admin/pages", "layout");
  redirect(`/admin/pages/${pageId}/edit?notice=revision_restored`);
}
