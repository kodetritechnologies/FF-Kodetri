import "server-only";
import { connectDb } from "@/lib/db";
import { Category } from "@/models/Category";
import { Page } from "@/models/Page";
import { visibleCategoryTypes } from "@/lib/master/category-visibility";

/** Pages and categories that can be added to a menu. Categories come out in tree order. */
export async function getMenuSources() {
  await connectDb();
  const [pages, allCategories, visible] = await Promise.all([
    Page.find({ deleted_at: null }).sort({ name: 1 }).limit(500).select("name slug").lean(),
    Category.find({}).sort({ type: 1, name: 1 }).limit(1000).select("name slug type parent").lean(),
    visibleCategoryTypes(),
  ]);
  // Only category types switched on under Master → Category are offered (all, until a switch is used).
  const categories = visible
    ? allCategories.filter((category) => visible.includes(category.type))
    : allCategories;

  const byParent = new Map<string, typeof categories>();
  for (const category of categories) {
    const key = category.parent ? String(category.parent) : "";
    byParent.set(key, [...(byParent.get(key) ?? []), category]);
  }
  const ordered: Array<{ id: string; name: string; slug: string; type: string; depth: number }> =
    [];
  const walk = (parent: string, depth: number) => {
    for (const category of byParent.get(parent) ?? []) {
      ordered.push({
        id: String(category._id),
        name: category.name,
        slug: category.slug,
        type: category.type,
        depth,
      });
      if (depth < 10) walk(String(category._id), depth + 1);
    }
  };
  walk("", 0);

  return {
    pages: pages.map((page) => ({ id: String(page._id), name: page.name, slug: page.slug })),
    categories: ordered,
  };
}
