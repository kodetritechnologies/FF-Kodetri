"use server";

import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { authorize, getCurrentAdmin } from "@/lib/auth/current";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { plainText } from "@/lib/security/sanitize";
import { Category } from "@/models/Category";
import { Tag } from "@/models/Tag";

export interface CreatedCategory {
  id: string;
  name: string;
  parent: string | null;
}

const categoriesSchema = z.object({
  names: z.array(z.string().trim().min(1).max(150)).min(1, "At least one name is required").max(30),
  parent: z.union([z.literal(""), z.string().regex(/^[0-9a-f]{24}$/)]),
  featured: z.boolean(),
  type: z.enum(["blog", "product"]).default("blog"),
});

/** Who may read the tags of a type: blog editors for blog tags, product editors for product tags. */
const TAG_MODULE = { blog: "Blog", product: "Product" } as const;

/** Creates one category per name (blog or product), all under the same parent. */
export async function createBlogCategoriesAction(
  input: unknown,
): Promise<{ ok: boolean; error?: string; created?: CreatedCategory[] }> {
  const actor = await authorize("Category", "create");
  if (!actor) return { ok: false, error: "You do not have permission to add categories." };

  const parsed = categoriesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message };

  await connectDb();
  let parent: string | null = null;
  if (parsed.data.parent) {
    const found = await Category.findOne({ _id: parsed.data.parent, type: parsed.data.type }).lean();
    if (!found) return { ok: false, error: "The parent category no longer exists." };
    parent = String(found._id);
  }

  const created: CreatedCategory[] = [];
  for (const raw of parsed.data.names) {
    const name = plainText(raw);
    if (!name) continue;
    const category = await new Category({
      name,
      slug: await uniqueSlug(Category, toSlug(name)),
      type: parsed.data.type,
      parent,
      is_featured: parsed.data.featured,
    }).save();
    created.push({ id: String(category._id), name, parent });
  }
  if (created.length === 0) return { ok: false, error: "At least one name is required" };

  await logActivity({
    module: "Category",
    action: "created",
    actorId: actor.id,
    actorName: actor.name,
    summary: `Created ${created.length} ${parsed.data.type} category(s): ${created.map((c) => c.name).join(", ")}`,
  });
  return { ok: true, created };
}

/** Tag suggestions while typing in the tag picker. */
export async function searchBlogTagsAction(term: string, type: "blog" | "product" = "blog"): Promise<Array<{ id: string; name: string }>> {
  const admin = await getCurrentAdmin();
  const kind = type === "product" ? "product" : "blog";
  if (!admin || !can(admin.access, TAG_MODULE[kind], "view")) return [];

  const text = String(term ?? "").trim().slice(0, 50);
  if (!text) return [];
  await connectDb();
  const pattern = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rows = await Tag.find({ type: kind, name: { $regex: pattern, $options: "i" } })
    .sort({ created_at: -1 })
    .limit(10)
    .lean();
  return rows.map((row) => ({ id: String(row._id), name: row.name }));
}
