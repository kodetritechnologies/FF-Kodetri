import "server-only";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { plainText } from "@/lib/security/sanitize";
import { CustomField } from "@/models/CustomField";
import { File } from "@/models/File";
import { CF_NAME, CUSTOM_FIELD_TYPES, FILE_RETURN_TYPES, type CustomFieldDef, type CustomFieldGroupView, type CustomFieldModule } from "./types";

const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);
const isRow = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const whole = (value: unknown, max: number) => Math.min(max, Math.max(0, Math.round(Number(value)) || 0));

/** Checks the fields sent by the group editor. */
export function cleanFieldDefs(input: unknown): { fields: CustomFieldDef[]; problems: string[] } {
  const problems: string[] = [];
  const fields: CustomFieldDef[] = [];
  for (const raw of (Array.isArray(input) ? input : []).slice(0, 100)) {
    if (!isRow(raw)) continue;
    const label = plainText(String(raw.label ?? "")).slice(0, 150);
    const name = String(raw.name ?? "").trim().toLowerCase();
    const type = CUSTOM_FIELD_TYPES.some((item) => item.value === raw.type) ? (raw.type as CustomFieldDef["type"]) : "text";
    const n = fields.length + 1;
    if (!label) problems.push(`Field #${n}: Display Label is required`);
    if (!name) problems.push(`Field #${n}: Field Name (ID) is required`);
    else if (!CF_NAME.test(name)) problems.push(`Field #${n}: Field Name (ID) may only use lowercase letters, numbers and _, starting with a letter`);
    fields.push({
      id: String(raw.id ?? "").replace(/[^\w-]/g, "").slice(0, 40) || `cf_${Math.random().toString(36).slice(2, 10)}`,
      label,
      name,
      type,
      default_value: type === "file" ? "" : plainText(String(raw.default_value ?? "")).slice(0, 1000),
      required: raw.required === true,
      char_limit: type === "text" || type === "textarea" ? whole(raw.char_limit, 100000) : 0,
      file_return_type: FILE_RETURN_TYPES.some((item) => item.value === raw.file_return_type) ? (raw.file_return_type as CustomFieldDef["file_return_type"]) : "url",
      upload_length: type === "file" ? whole(raw.upload_length, 50) : 0,
      max_size_mb: type === "file" ? whole(raw.max_size_mb, 100) : 0,
    });
  }
  const seen = new Set<string>();
  for (const field of fields) {
    if (field.name && seen.has(field.name)) problems.push(`Two fields use the Field Name "${field.name}".`);
    seen.add(field.name);
  }
  if (fields.length === 0) problems.push("Add at least one field.");
  return { fields, problems: [...new Set(problems)] };
}

/** The groups of a module that are not in the trash, oldest first. */
export async function customFieldGroups(module: CustomFieldModule) {
  await connectDb();
  const docs = await CustomField.find({ module, deleted_at: null }).sort({ created_at: 1 }).lean();
  return docs.map((doc) => ({ id: String(doc._id), name: doc.name, fields: (doc.fields ?? []) as CustomFieldDef[] }));
}

/** The groups with their saved values (or defaults on a new record), for an edit screen. */
export async function customFieldView(module: CustomFieldModule, saved: Record<string, unknown> | null): Promise<CustomFieldGroupView[]> {
  const groups = await customFieldGroups(module);
  const fileIds = new Set<string>();
  for (const group of groups)
    for (const field of group.fields)
      if (field.type === "file") for (const item of [saved?.[field.name]].flat()) if (isId(String(item ?? ""))) fileIds.add(String(item));
  const files = fileIds.size ? await File.find({ _id: { $in: [...fileIds] } }).select("path original_name kind").lean() : [];
  const byId = new Map(files.map((file) => [String(file._id), { id: String(file._id), url: mediaUrl(file.path), name: file.original_name, isImage: file.kind === "image" }]));
  return groups.map((group) => ({
    ...group,
    fields: group.fields.map((field) => {
      const value = saved ? saved[field.name] : undefined;
      if (field.type === "file")
        return { ...field, value: "", files: [value].flat().map((item) => byId.get(String(item ?? ""))).filter((item): item is NonNullable<typeof item> => Boolean(item)) };
      return { ...field, value: value === undefined || value === null ? (saved ? "" : field.default_value) : String(value), files: [] };
    }),
  }));
}

/**
 * Reads the custom field inputs ("cf:<name>") of a page or blog form and checks them.
 * Errors are keyed by input name. Values of fields that no longer exist are kept.
 */
export async function readCustomFields(
  module: CustomFieldModule,
  formData: FormData,
  previous: Record<string, unknown> = {},
): Promise<{ values: Record<string, unknown>; errors: Record<string, string> }> {
  const groups = await customFieldGroups(module);
  const values: Record<string, unknown> = { ...previous };
  const errors: Record<string, string> = {};
  for (const field of groups.flatMap((group) => group.fields)) {
    const key = `cf:${field.name}`;
    const raw = String(formData.get(key) ?? "");
    if (field.type === "file") {
      const max = field.file_return_type === "array" ? field.upload_length || 10 : 1;
      const ids = raw.split(",").map((item) => item.trim()).filter(isId);
      const found = ids.length ? await File.find({ _id: { $in: ids } }).select("size original_name").lean() : [];
      const ok = ids.filter((item) => found.some((file) => String(file._id) === item));
      if (ok.length > max) errors[key] = `${field.label}: choose up to ${max} file${max === 1 ? "" : "s"}.`;
      const big = field.max_size_mb ? found.find((file) => file.size > field.max_size_mb * 1024 * 1024) : null;
      if (big) errors[key] = `${field.label}: "${big.original_name}" is larger than ${field.max_size_mb} MB.`;
      if (field.required && ok.length === 0) errors[key] = `${field.label} is required.`;
      values[field.name] = field.file_return_type === "array" ? ok.slice(0, max) : (ok[0] ?? "");
      continue;
    }
    const text = field.type === "textarea" ? plainText(raw.replace(/\r\n/g, "\n")) : plainText(raw);
    if (field.required && !text) errors[key] = `${field.label} is required.`;
    else if (field.char_limit && text.length > field.char_limit) errors[key] = `${field.label} can have up to ${field.char_limit} characters.`;
    if (field.type === "number") {
      if (text && !/^-?\d+(\.\d+)?$/.test(text)) errors[key] = `${field.label} must be a number.`;
      values[field.name] = text === "" ? "" : Number(text);
    } else values[field.name] = text.slice(0, 100000);
  }
  return { values, errors };
}

/**
 * Custom field values as the website gets them: text and numbers as they are, files as
 * set by the field (address, id, or a list of addresses).
 */
export async function publicCustomFields(module: CustomFieldModule, saved: Record<string, unknown> | null | undefined): Promise<Record<string, string | number | string[]>> {
  const [single] = await publicCustomFieldsBatch(module, [saved]);
  return single;
}

/** Batch version of `publicCustomFields` so product catalogs resolve all file URLs in one query. */
export async function publicCustomFieldsBatch(
  module: CustomFieldModule,
  rows: Array<Record<string, unknown> | null | undefined>,
): Promise<Array<Record<string, string | number | string[]>>> {
  if (rows.length === 0) return [];
  const groups = await customFieldGroups(module);
  const fields = groups.flatMap((group) => group.fields);
  if (fields.length === 0) return rows.map(() => ({}));

  const fileFields = fields.filter((field) => field.type === "file");
  const ids = new Set<string>();
  for (const saved of rows) {
    const data = saved ?? {};
    for (const field of fileFields) {
      for (const item of [data[field.name]].flat()) {
        const s = String(item ?? "");
        if (isId(s)) ids.add(s);
      }
    }
  }

  const files = ids.size ? await File.find({ _id: { $in: [...ids] } }).select("path").lean() : [];
  const url = new Map(files.map((file) => [String(file._id), mediaUrl(file.path)]));

  return rows.map((saved) => {
    const data = saved ?? {};
    const out: Record<string, string | number | string[]> = {};
    for (const field of fields) {
      const value = data[field.name];
      if (field.type !== "file") {
        out[field.name] = typeof value === "number" ? value : String(value ?? "");
        continue;
      }
      const list = [value].flat().map(String).filter((item) => url.has(item));
      if (field.file_return_type === "array") out[field.name] = list.map((item) => url.get(item)!);
      else if (field.file_return_type === "id") out[field.name] = list[0] ?? "";
      else out[field.name] = list[0] ? url.get(list[0])! : "";
    }
    return out;
  });
}
