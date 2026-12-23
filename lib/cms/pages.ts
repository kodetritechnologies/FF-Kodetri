import "server-only";
import { mediaUrl } from "@/lib/uploads";
import { File } from "@/models/File";
import { Status } from "@/models/Status";

/** Fields of a page that are kept in its revision history. */
export const PAGE_REVISION_FIELDS = [
  "custom_fields",
  "name",
  "slug",
  "content",
  "meta_title",
  "meta_keywords",
  "meta_description",
  "focus_keyword",
  "robots_meta",
  "canonical_url",
  "schema_markup",
  "published_at",
  "featured_image",
  "status",
  "template",
  "is_homepage",
  "builder",
  "layout",
] as const;

export interface StatusOption {
  id: string;
  name: string;
  slug: string;
  color: string;
}

/** Statuses a page can have (the "content" group), in their set order. */
export async function pageStatuses(): Promise<StatusOption[]> {
  const rows = await Status.find({ group: "content" }).sort({ sort_order: 1 }).lean();
  return rows.map((row) => ({
    id: String(row._id),
    name: row.name,
    slug: row.slug,
    color: row.color,
  }));
}

/** Looks up image URLs for a list of file ids. Missing files are simply absent from the map. */
export async function imageUrls(ids: unknown[]): Promise<Map<string, string>> {
  const wanted = [...new Set(ids.filter(Boolean).map(String))];
  if (wanted.length === 0) return new Map();
  const files = await File.find({ _id: { $in: wanted } })
    .select("path")
    .lean();
  return new Map(files.map((file) => [String(file._id), mediaUrl(file.path)]));
}

/** "2026-10-13" for a date input, or "" when there is no date. */
export function toDateInput(value: Date | string | null | undefined): string {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

/** Reads a date input value. Returns undefined when the text is not a real date. */
export function parseDateInput(text: string): Date | null | undefined {
  if (!text) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return undefined;
  const date = new Date(`${text}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
