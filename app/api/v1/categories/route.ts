import { absolute, preflight, v1 } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { ok } from "@/lib/http/response";
import { siteCached } from "@/lib/site/site-cache";
import { Category } from "@/models/Category";
import { File } from "@/models/File";

interface ApiCategory {
  id: string;
  name: string;
  slug: string;
  type: string;
  parent: string | null;
  featured: boolean;
  image: string | null;
  children?: ApiCategory[];
}

/** GET /api/v1/categories: ?type=blog (default all types) &tree=1 for nested children. */
export const GET = v1(async (request: Request) => {
  const params = new URL(request.url).searchParams;
  const type = (params.get("type") ?? "").trim().toLowerCase().slice(0, 40);
  const flat = await siteCached(`api:categories:${type}`, async () => {
    await connectDb();
    const rows = await Category.find(type ? { type } : {}).sort({ name: 1 }).lean();
    const files = await File.find({ _id: { $in: rows.map((row) => row.featured_image).filter(Boolean) } }).select("path").lean();
    const images = new Map(files.map((file) => [String(file._id), mediaUrl(file.path)]));
    return rows.map((row) => ({
      id: String(row._id),
      name: row.name,
      slug: row.slug,
      type: row.type,
      parent: row.parent ? String(row.parent) : null,
      featured: row.is_featured === true,
      image: row.featured_image ? absolute(images.get(String(row.featured_image))) : null,
    }));
  });
  if (!["1", "true"].includes(params.get("tree") ?? "")) return ok(flat);
  const byParent = new Map<string | null, ApiCategory[]>();
  for (const row of flat) byParent.set(row.parent, [...(byParent.get(row.parent) ?? []), { ...row }]);
  const ids = new Set(flat.map((row) => row.id));
  const build = (parent: string | null): ApiCategory[] => (byParent.get(parent) ?? []).map((row) => ({ ...row, children: build(row.id) }));
  // Rows whose parent is missing (or of another type) are treated as top level.
  const roots = flat.filter((row) => row.parent === null || !ids.has(row.parent)).map((row) => ({ ...row, children: build(row.id) }));
  return ok(roots);
});

export const OPTIONS = preflight;
