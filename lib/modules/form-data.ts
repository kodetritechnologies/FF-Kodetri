import "server-only";
import { Types } from "mongoose";
import type { FieldFile } from "@/components/admin/image-field";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { Admin } from "@/models/Admin";
import { Category } from "@/models/Category";
import { Currency } from "@/models/Currency";
import { File } from "@/models/File";
import { Language } from "@/models/Language";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Region } from "@/models/Region";
import { Status } from "@/models/Status";
import type { ModuleInfo } from "./load";
import { recordTitle } from "./values";

type Choice = { id: string; name: string; parent?: string };
type RegionNode = { id: string; name: string; type: string; parent: string };

const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);
const asList = (value: unknown): string[] =>
  (Array.isArray(value) ? value.map(String) : value ? String(value).split(",") : []).map((item) => item.trim()).filter(isId);

/** The options of the predefined dropdowns and the categories, by field name. */
export async function formChoices(def: ModuleInfo): Promise<Record<string, Choice[]>> {
  await connectDb();
  const out: Record<string, Choice[]> = {};
  const cache = new Map<string, Promise<Choice[]>>();
  const once = (key: string, load: () => Promise<Choice[]>) => {
    if (!cache.has(key)) cache.set(key, load());
    return cache.get(key)!;
  };
  for (const field of def.fields) {
    if (field.type === "category")
      out[field.name] = await once(`category:${field.category_type}`, async () =>
        (await Category.find({ type: field.category_type }).select("name parent").sort({ name: 1 }).limit(2000).lean()).map((row) => ({
          id: String(row._id),
          name: row.name,
          parent: row.parent ? String(row.parent) : "",
        })),
      );
    if (field.type !== "dropdown" || field.dropdown_type !== "predefined") continue;
    const source = field.source === "module" ? `module:${field.source_module}` : (field.source ?? "");
    out[field.name] = await once(source, async () => {
      switch (field.source) {
        case "admins":
          return (await Admin.find({ status: "active" }).select("first_name last_name email").sort({ first_name: 1 }).lean()).map((row) => ({
            id: String(row._id),
            name: `${row.first_name} ${row.last_name}`.trim() || row.email,
          }));
        case "statuses":
          return (await Status.find().select("name group").sort({ group: 1, sort_order: 1 }).lean()).map((row) => ({ id: String(row._id), name: `${row.name} (${row.group})` }));
        case "currencies":
          return (await Currency.find({ is_active: true }).select("name code").sort({ name: 1 }).lean()).map((row) => ({ id: String(row._id), name: `${row.name} (${row.code})` }));
        case "languages":
          return (await Language.find({ is_active: true }).select("name").sort({ name: 1 }).lean()).map((row) => ({ id: String(row._id), name: row.name }));
        case "module": {
          const other = await ModuleDef.findOne({ slug: field.source_module, deleted_at: null }).lean();
          if (!other) return [];
          const rows = await ModuleRecord.find({ module: other._id, deleted_at: null }).select("slug data").sort({ created_at: -1 }).limit(1000).lean();
          return rows.map((row) => ({ id: String(row._id), name: recordTitle(other.slug_key, row) }));
        }
        default:
          return [];
      }
    });
  }
  return out;
}

/** The chosen files of each attachment field, for the File Manager picker. */
export async function formFiles(def: ModuleInfo, data: Record<string, unknown>): Promise<Record<string, FieldFile[]>> {
  const byField = def.fields.filter((field) => field.type === "attachment").map((field) => [field.name, asList(data[field.name])] as const);
  const ids = byField.flatMap(([, list]) => list);
  if (ids.length === 0) return {};
  const rows = await File.find({ _id: { $in: ids } }).select("path original_name kind").lean();
  const files = new Map<string, FieldFile>(rows.map((row) => [String(row._id), { id: String(row._id), url: mediaUrl(row.path), name: row.original_name, isImage: row.kind === "image" }]));
  return Object.fromEntries(byField.map(([name, list]) => [name, list.map((item) => files.get(item)).filter((file): file is FieldFile => Boolean(file))]));
}

/** The chosen regions of each region field, with their parents so the dropdowns can show them. */
export async function formRegions(def: ModuleInfo, data: Record<string, unknown>): Promise<Record<string, RegionNode[]>> {
  const out: Record<string, RegionNode[]> = {};
  for (const field of def.fields.filter((item) => item.type === "region")) {
    const ids = asList(data[field.name]);
    if (ids.length === 0) continue;
    const rows = await Region.find({ _id: { $in: ids.map((item) => new Types.ObjectId(item)) } }).select("name type parent").lean();
    out[field.name] = rows.map((row) => ({ id: String(row._id), name: row.name, type: row.type, parent: row.parent ? String(row.parent) : "" }));
  }
  return out;
}
