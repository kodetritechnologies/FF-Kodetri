import "server-only";
import { connectDb } from "@/lib/db";
import { Category } from "@/models/Category";
import { OPTION_TYPES, type FormOption, type FormRow } from "./fields";

/**
 * Resolves dynamic option sources (e.g., `options_source: "categories:tour"`) from Master → Category.
 */
export async function resolveFormRows(rows: FormRow[]): Promise<FormRow[]> {
  const sources = new Set<string>();
  for (const row of rows) {
    for (const col of row.columns) {
      for (const field of col.fields) {
        if (OPTION_TYPES.includes(field.type) && field.options_source?.startsWith("categories")) {
          sources.add(field.options_source);
        }
      }
    }
  }
  if (sources.size === 0) return rows;

  await connectDb();
  const bySource = new Map<string, FormOption[]>();
  for (const src of sources) {
    const [, type = "all"] = src.split(":");
    const filter = type && type !== "all" ? { type: type.toLowerCase() } : {};
    const cats = await Category.find(filter)
      .sort({ is_featured: -1, name: 1 })
      .select("name slug")
      .limit(200)
      .lean();
    bySource.set(
      src,
      cats.map((c) => ({ label: c.name, value: c.slug })),
    );
  }

  return rows.map((row) => ({
    ...row,
    columns: row.columns.map((col) => ({
      ...col,
      fields: col.fields.map((field) => {
        if (!field.options_source || !bySource.has(field.options_source)) return field;
        const dynamic = bySource.get(field.options_source)!;
        return { ...field, options: dynamic };
      }),
    })),
  }));
}
