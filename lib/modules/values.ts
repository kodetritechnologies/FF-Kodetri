import "server-only";
import bcrypt from "bcryptjs";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { plainText, richText } from "@/lib/security/sanitize";
import { Admin } from "@/models/Admin";
import { Category } from "@/models/Category";
import { Currency } from "@/models/Currency";
import { File } from "@/models/File";
import { Language } from "@/models/Language";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Region } from "@/models/Region";
import { Status } from "@/models/Status";
import { fieldTitle, regionLevelOf, type ModuleField } from "./fields";
import type { ModuleInfo } from "./load";

const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);
const asList = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.map((item) => String(item ?? "").trim()).filter(Boolean);
  const text = String(value ?? "").trim();
  return text ? text.split(",").map((item) => item.trim()).filter(Boolean) : [];
};
const today = () => new Date().toISOString().slice(0, 10);

/** Is a value empty for the "required" check? */
export const isEmptyValue = (value: unknown) =>
  value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);

/** Records of another module offered by a "Records of another module" dropdown. */
async function moduleChoiceIds(slug: string, ids: string[]): Promise<Set<string>> {
  const def = await ModuleDef.findOne({ slug, deleted_at: null }).select("_id").lean();
  if (!def) return new Set();
  const found = await ModuleRecord.find({ _id: { $in: ids }, module: def._id, deleted_at: null }).select("_id").lean();
  return new Set(found.map((row) => String(row._id)));
}

/** Which of `ids` exist in the list a predefined dropdown offers. */
async function existingChoices(field: ModuleField, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const filter = { _id: { $in: ids } };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- lean rows of several models
  let rows: any[] = [];
  switch (field.source) {
    case "admins":
      rows = await Admin.find(filter).select("_id").lean();
      break;
    case "statuses":
      rows = await Status.find(filter).select("_id").lean();
      break;
    case "currencies":
      rows = await Currency.find(filter).select("_id").lean();
      break;
    case "languages":
      rows = await Language.find(filter).select("_id").lean();
      break;
    case "module":
      return moduleChoiceIds(field.source_module ?? "", ids);
  }
  return new Set(rows.map((row) => String(row._id)));
}

/**
 * Reads and checks the values of one record from the submitted form.
 * `previous` holds the saved values when editing (a blank password keeps the old one).
 */
export async function cleanRecordInput(
  def: ModuleInfo,
  input: Record<string, unknown>,
  previous: Record<string, unknown> = {},
): Promise<{ data: Record<string, unknown>; errors: Record<string, string> }> {
  await connectDb();
  const data: Record<string, unknown> = {};
  const errors: Record<string, string> = {};

  for (const field of def.fields) {
    const title = fieldTitle(field);
    const raw = input[field.name];
    let value: unknown = null;

    switch (field.type) {
      case "input": {
        const typed = plainText(String(raw ?? "")).slice(0, 2000);
        const kind = field.input_type ?? "text";
        if (kind === "password") {
          if (!typed) value = previous[field.name] ?? "";
          else if (typed.length < 6) errors[field.name] = `${title} must be at least 6 characters.`;
          else value = await bcrypt.hash(typed, 10);
          break;
        }
        value = typed;
        if (!typed) break;
        if (kind === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(typed)) errors[field.name] = "Please enter a valid email address";
        if (kind === "url" && !/^https?:\/\/\S+$/i.test(typed)) errors[field.name] = `${title} must be a full address starting with https://`;
        if (kind === "tel" && !/^\+?[\d\s()-]{5,20}$/.test(typed)) errors[field.name] = `${title} must be a valid phone number.`;
        if (kind === "number") {
          if (!/^-?\d+(\.\d+)?$/.test(typed)) errors[field.name] = `${title} must be a number.`;
          else if (typed.startsWith("-") && !field.allow_negative) errors[field.name] = `${title} cannot be negative.`;
          else if (typed.replace(/[^\d]/g, "").length > (field.max_digits ?? 10))
            errors[field.name] = `${title} can have up to ${field.max_digits ?? 10} digits.`;
          else value = Number(typed);
        }
        break;
      }
      case "textarea":
        value = plainText(String(raw ?? "")).slice(0, 20000);
        break;
      case "ckeditor":
        value = richText(String(raw ?? "").slice(0, 300000));
        if (!plainText(String(value)) && !/<img|<iframe/i.test(String(value))) value = "";
        break;
      case "dropdown": {
        const picked = asList(raw).slice(0, 200);
        let valid: string[];
        if (field.dropdown_type === "predefined") {
          const ids = picked.filter(isId);
          const found = await existingChoices(field, ids);
          valid = ids.filter((item) => found.has(item));
        } else {
          const keys = new Set((field.options ?? []).map((option) => option.key));
          valid = picked.filter((item) => keys.has(item));
        }
        if (valid.length < picked.length) errors[field.name] = `${title}: choose from the list.`;
        value = field.multiple ? valid : (valid[0] ?? "");
        break;
      }
      case "radio": {
        const picked = String(raw ?? "");
        if (picked && !(field.options ?? []).some((option) => option.key === picked)) errors[field.name] = `${title}: choose from the list.`;
        value = picked;
        break;
      }
      case "checkbox": {
        const keys = new Set((field.options ?? []).map((option) => option.key));
        value = asList(raw).filter((item) => keys.has(item));
        break;
      }
      case "datepicker": {
        const date = String(raw ?? "").trim();
        if (!date) value = "";
        else if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) errors[field.name] = `${title} must be a valid date.`;
        else if (field.disable_past && date < today() && date !== previous[field.name])
          errors[field.name] = `${title} cannot be in the past.`;
        else value = date;
        break;
      }
      case "attachment": {
        const multiple = field.attachment_type === "images" || field.attachment_type === "documents";
        const ids = asList(raw).filter(isId).slice(0, 50);
        const files = ids.length ? await File.find({ _id: { $in: ids } }).select("mime size original_name").lean() : [];
        const byId = new Map(files.map((file) => [String(file._id), file]));
        const kept: string[] = [];
        for (const fileId of ids) {
          const file = byId.get(fileId);
          if (!file) continue;
          if (field.mime_types?.length && !field.mime_types.includes(file.mime)) {
            errors[field.name] = `${title}: "${file.original_name}" is not an allowed file type.`;
            continue;
          }
          if (field.max_size_kb && file.size > field.max_size_kb * 1024) {
            errors[field.name] = `${title}: "${file.original_name}" is larger than ${field.max_size_kb} KB.`;
            continue;
          }
          kept.push(fileId);
        }
        value = multiple ? kept : (kept[0] ?? "");
        break;
      }
      case "category": {
        const ids = asList(raw).filter(isId).slice(0, 200);
        const found = ids.length
          ? await Category.find({ _id: { $in: ids }, type: field.category_type }).select("_id").lean()
          : [];
        const valid = new Set(found.map((row) => String(row._id)));
        const kept = ids.filter((item) => valid.has(item));
        value = field.multiple ? kept : kept.slice(0, 1);
        break;
      }
      case "region": {
        const ids = asList(raw).filter(isId).slice(0, 500);
        const found = ids.length ? await Region.find({ _id: { $in: ids } }).select("_id type").lean() : [];
        const levels = new Set<string>(field.region_levels ?? []);
        const valid = new Set(found.filter((row) => levels.has(regionLevelOf(row.type) ?? "")).map((row) => String(row._id)));
        value = ids.filter((item) => valid.has(item));
        if (field.required && !field.multiple) {
          const types = new Set(found.filter((row) => valid.has(String(row._id))).map((row) => regionLevelOf(row.type)));
          const missing = (field.region_levels ?? []).filter((level) => !types.has(level));
          if (missing.length && (value as string[]).length)
            errors[field.name] = `${title}: ${missing.map((level) => level[0].toUpperCase() + level.slice(1)).join(", ")} required.`;
        }
        break;
      }
      case "switch":
        value = raw === true || raw === "true" || raw === "on" || raw === "yes";
        break;
    }

    if (field.required && !errors[field.name] && field.type !== "switch" && isEmptyValue(value))
      errors[field.name] = `${title} is required.`;
    data[field.name] = value;
  }
  // Values of fields that were removed from the module are kept, so adding the field back restores them.
  for (const [key, old] of Object.entries(previous)) if (!(key in data)) data[key] = old;
  return { data, errors };
}

/** Everything needed to show the values of some records as text, names and links. */
export interface Lookups {
  files: Map<string, { url: string; name: string; kind: string }>;
  names: Map<string, string>;
}

/** Looks up the files, categories, regions and dropdown records used by these records, in a few queries. */
export async function loadLookups(def: ModuleInfo, records: Array<{ data?: unknown }>): Promise<Lookups> {
  const fileIds = new Set<string>();
  const byModel: Record<string, Set<string>> = {};
  const add = (key: string, ids: string[]) => {
    byModel[key] ??= new Set();
    for (const item of ids) if (isId(item)) byModel[key].add(item);
  };
  for (const record of records) {
    const data = (record.data ?? {}) as Record<string, unknown>;
    for (const field of def.fields) {
      const ids = asList(data[field.name]);
      if (field.type === "attachment") ids.filter(isId).forEach((item) => fileIds.add(item));
      else if (field.type === "category") add("category", ids);
      else if (field.type === "region") add("region", ids);
      else if (field.type === "dropdown" && field.dropdown_type === "predefined")
        add(field.source === "module" ? `module:${field.source_module}` : (field.source ?? ""), ids);
    }
  }
  const files = new Map<string, { url: string; name: string; kind: string }>();
  const names = new Map<string, string>();
  if (fileIds.size) {
    const rows = await File.find({ _id: { $in: [...fileIds] } }).select("path original_name kind").lean();
    for (const row of rows) files.set(String(row._id), { url: mediaUrl(row.path), name: row.original_name, kind: row.kind });
  }
  for (const [key, set] of Object.entries(byModel)) {
    const ids = [...set];
    if (ids.length === 0) continue;
    const filter = { _id: { $in: ids.map((item) => new Types.ObjectId(item)) } };
    if (key === "category") (await Category.find(filter).select("name").lean()).forEach((row) => names.set(String(row._id), row.name));
    else if (key === "region") (await Region.find(filter).select("name").lean()).forEach((row) => names.set(String(row._id), row.name));
    else if (key === "admins")
      (await Admin.find(filter).select("first_name last_name").lean()).forEach((row) =>
        names.set(String(row._id), `${row.first_name} ${row.last_name}`.trim()),
      );
    else if (key === "statuses") (await Status.find(filter).select("name").lean()).forEach((row) => names.set(String(row._id), row.name));
    else if (key === "currencies")
      (await Currency.find(filter).select("name code").lean()).forEach((row) => names.set(String(row._id), `${row.name} (${row.code})`));
    else if (key === "languages") (await Language.find(filter).select("name").lean()).forEach((row) => names.set(String(row._id), row.name));
    else if (key.startsWith("module:")) {
      const other = await ModuleDef.findOne({ slug: key.slice(7) }).lean();
      const rows = await ModuleRecord.find(filter).select("slug data").lean();
      for (const row of rows) names.set(String(row._id), recordTitle(other?.slug_key ?? "", row));
    }
  }
  return { files, names };
}

/** The name shown for a record: its slug field's value, else the first text value, else its slug. */
export function recordTitle(slugKey: string, record: { slug?: string; data?: unknown }): string {
  const data = (record.data ?? {}) as Record<string, unknown>;
  const fromKey = slugKey ? String(data[slugKey] ?? "") : "";
  if (fromKey) return fromKey;
  const firstText = Object.values(data).find((value) => typeof value === "string" && value && !value.startsWith("$2"));
  return String(firstText ?? record.slug ?? "Record").slice(0, 120);
}

/** A value ready to show: plain text, or files. */
export type ShownValue =
  | { kind: "text"; text: string; html?: boolean }
  | { kind: "files"; files: Array<{ url: string; name: string; kind: string }> }
  | { kind: "empty" };

/** Turns a stored value into something to show in the list, on the website and in the API. */
export function showValue(field: ModuleField, value: unknown, lookups: Lookups): ShownValue {
  if (isEmptyValue(value) && field.type !== "switch") return { kind: "empty" };
  const labelOf = (key: string) => (field.options ?? []).find((option) => option.key === key)?.value ?? key;
  switch (field.type) {
    case "input":
      if (field.input_type === "password") return { kind: "text", text: "••••••" };
      return { kind: "text", text: String(value) };
    case "ckeditor":
      return { kind: "text", text: String(value), html: true };
    case "switch":
      return { kind: "text", text: value === true ? "Yes" : "No" };
    case "attachment": {
      const files = asList(value)
        .map((item) => lookups.files.get(item))
        .filter((file): file is NonNullable<typeof file> => Boolean(file));
      return files.length ? { kind: "files", files } : { kind: "empty" };
    }
    case "dropdown":
      if (field.dropdown_type === "predefined")
        return { kind: "text", text: asList(value).map((item) => lookups.names.get(item) ?? "—").join(", ") };
      return { kind: "text", text: asList(value).map(labelOf).join(", ") };
    case "radio":
    case "checkbox":
      return { kind: "text", text: asList(value).map(labelOf).join(", ") };
    case "category":
    case "region":
      return { kind: "text", text: asList(value).map((item) => lookups.names.get(item) ?? "—").join(", ") };
    default:
      return { kind: "text", text: String(value) };
  }
}

/** The values of a record as plain JSON for the API: names instead of ids, addresses for files. */
export function publicValues(def: ModuleInfo, data: Record<string, unknown>, lookups: Lookups, origin = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of def.fields) {
    if (field.type === "input" && field.input_type === "password") continue;
    const value = data[field.name];
    if (field.type === "attachment") {
      const files = asList(value)
        .map((item) => lookups.files.get(item))
        .filter((file): file is NonNullable<typeof file> => Boolean(file))
        .map((file) => ({ url: `${origin}${file.url}`, name: file.name, type: file.kind }));
      out[field.name] = field.attachment_type === "images" || field.attachment_type === "documents" ? files : (files[0] ?? null);
      continue;
    }
    if (
      field.type === "category" ||
      field.type === "region" ||
      (field.type === "dropdown" && field.dropdown_type === "predefined")
    ) {
      const items = asList(value).map((item) => ({ id: item, name: lookups.names.get(item) ?? null }));
      out[field.name] = field.multiple || field.type === "region" || field.type === "category" ? items : (items[0] ?? null);
      continue;
    }
    out[field.name] = value ?? null;
  }
  return out;
}
