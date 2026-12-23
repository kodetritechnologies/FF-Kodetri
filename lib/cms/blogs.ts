import "server-only";
import { Category } from "@/models/Category";
import { Tag } from "@/models/Tag";

/** Fields of a blog post that are kept in its revision history. */
export const BLOG_REVISION_FIELDS = [
  "custom_fields",
  "name",
  "slug",
  "content",
  "categories",
  "tags",
  "meta_title",
  "meta_keywords",
  "meta_description",
  "focus_keyword",
  "robots_meta",
  "canonical_url",
  "schema_markup",
  "published_at",
  "featured_image",
  "featured",
] as const;

export interface CategoryNode {
  id: string;
  name: string;
  parent: string | null;
}

/** Every blog category, flat; the picker builds the tree from `parent`. */
export async function blogCategories(): Promise<CategoryNode[]> {
  const rows = await Category.find({ type: "blog" }).sort({ name: 1 }).lean();
  return rows.map((row) => ({
    id: String(row._id),
    name: row.name,
    parent: row.parent ? String(row.parent) : null,
  }));
}

export interface TagOption {
  id: string;
  name: string;
}

export async function tagsByIds(ids: unknown[]): Promise<TagOption[]> {
  if (ids.length === 0) return [];
  const rows = await Tag.find({ _id: { $in: ids } }).lean();
  return rows.map((row) => ({ id: String(row._id), name: row.name }));
}

/** The newest blog tags, offered as suggestions before the person types. */
export async function recentTags(limit = 10): Promise<TagOption[]> {
  const rows = await Tag.find({ type: "blog" }).sort({ created_at: -1 }).limit(limit).lean();
  return rows.map((row) => ({ id: String(row._id), name: row.name }));
}

/** Id → name for every category and tag, used to make revision diffs readable. */
export async function taxonomyNames(): Promise<Record<string, string>> {
  const [categories, tags] = await Promise.all([
    Category.find({ type: "blog" }).select("name").lean(),
    Tag.find({ type: "blog" }).select("name").lean(),
  ]);
  const names: Record<string, string> = {};
  for (const row of [...categories, ...tags]) names[String(row._id)] = row.name;
  return names;
}
