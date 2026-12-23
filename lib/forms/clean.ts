import "server-only";
import { plainText, richText } from "@/lib/security/sanitize";
import {
  formId,
  newField,
  OPTION_TYPES,
  type FormColumn,
  type FormField,
  type FormFieldType,
  type FormOption,
  type FormRow,
} from "./fields";

const TYPES = new Set<FormFieldType>([
  "text",
  "email",
  "tel",
  "url",
  "password",
  "number",
  "textarea",
  "date",
  "time",
  "datetime-local",
  "month",
  "week",
  "select",
  "radio",
  "checkbox",
  "autocomplete",
  "fileupload",
  "image",
  "hidden",
  "color",
  "captcha",
  "header",
  "paragraph",
  "price",
  "total",
  "submit",
]);

const isRow = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max = 200) => plainText(String(value ?? "")).slice(0, max);
const cssName = (value: unknown) =>
  String(value ?? "")
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
const htmlId = (value: unknown) =>
  String(value ?? "")
    .replace(/[^\w-]/g, "")
    .slice(0, 60);
const numberText = (value: unknown) =>
  /^-?\d{0,12}(\.\d{1,4})?$/.test(String(value ?? "").trim()) ? String(value ?? "").trim() : "";
const toName = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);

function cleanOptions(input: unknown): FormOption[] {
  const rows = Array.isArray(input) ? input.filter(isRow).slice(0, 100) : [];
  const options = rows
    .map((row) => {
      const label = text(row.label, 150);
      const value = text(row.value, 150) || toName(label).replace(/_/g, "-");
      const price = numberText(row.price);
      return { label: label || value, value, ...(price ? { price } : {}) };
    })
    .filter((option) => option.label && option.value);
  return options.length > 0 ? options : [{ label: "Option 1", value: "option-1" }];
}

function cleanField(input: unknown, defaultCurrency: string): FormField | null {
  if (!isRow(input) || !TYPES.has(input.type as FormFieldType)) return null;
  const type = input.type as FormFieldType;
  const base = newField(type, defaultCurrency);
  const field: FormField = {
    ...base,
    id: /^[\w-]{3,60}$/.test(String(input.id)) ? String(input.id) : base.id,
    name: toName(String(input.name ?? "")),
    label: text(input.label) || base.label,
    placeholder: text(input.placeholder),
    required: input.required === true,
    field_id: htmlId(input.field_id),
    field_class: cssName(input.field_class),
    searchable: input.searchable === true,
    allow_export: input.allow_export !== false,
  };
  if (type === "textarea") field.rows = Math.min(30, Math.max(1, Number(input.rows) || 3));
  if (type === "number" || type === "price")
    Object.assign(field, {
      min: numberText(input.min),
      max: numberText(input.max),
      step: numberText(input.step),
    });
  if (type === "fileupload" || type === "image") {
    field.accept =
      String(input.accept ?? "")
        .replace(/[^\w\s.,/*+-]/g, "")
        .slice(0, 200) || (type === "image" ? "image/*" : "");
    field.multiple = input.multiple === true;
  }
  if (type === "hidden" || type === "submit")
    field.value = text(input.value) || (type === "submit" ? "Submit" : "");
  if (type === "color")
    field.value = /^#[0-9a-f]{6}$/i.test(String(input.value)) ? String(input.value) : "#000000";
  if (type === "price" || type === "total" || OPTION_TYPES.includes(type))
    field.currency = /^[A-Z]{3}$/.test(String(input.currency)) ? String(input.currency) : defaultCurrency;
  if (OPTION_TYPES.includes(type)) {
    const src = String(input.options_source ?? "").trim().toLowerCase();
    field.options_source = /^categories(?::[a-z0-9_-]{1,40})?$/.test(src) ? src : "";
    field.enable_prices = input.enable_prices === true;
    field.options = cleanOptions(input.options).map((option) =>
      field.enable_prices ? option : { label: option.label, value: option.value },
    );
  }
  if (type === "header") {
    field.subtype = /^h[1-6]$/.test(String(input.subtype)) ? String(input.subtype) : "h3";
    field.content = text(input.content, 300) || "Header Text";
  }
  if (type === "paragraph")
    field.content =
      richText(String(input.content ?? "").slice(0, 5000)) || "Paragraph text goes here...";
  if (type === "captcha")
    field.captcha_action =
      String(input.captcha_action ?? "submit")
        .replace(/[^\w/]/g, "")
        .slice(0, 40) || "submit";
  return field;
}

/**
 * Turns whatever the builder sent into a valid form: known field types only, every answer
 * field with its own name, one captcha at most, sizes kept in range, text cleaned.
 */
export function cleanFormContent(
  input: unknown,
  defaultCurrency = "INR",
): { rows: FormRow[]; error?: string } {
  const rows: FormRow[] = [];
  const names = new Set<string>();
  let captchas = 0;
  let fields = 0;
  for (const rawRow of Array.isArray(input) ? input.filter(isRow).slice(0, 50) : []) {
    const columns: FormColumn[] = [];
    for (const rawColumn of Array.isArray(rawRow.columns)
      ? rawRow.columns.filter(isRow).slice(0, 12)
      : []) {
      const column: FormColumn = {
        id: /^[\w-]{3,60}$/.test(String(rawColumn.id)) ? String(rawColumn.id) : formId("col"),
        width: Math.min(12, Math.max(1, Math.round(Number(rawColumn.width) || 6))),
        fields: [],
      };
      for (const rawField of Array.isArray(rawColumn.fields) ? rawColumn.fields : []) {
        const field = cleanField(rawField, defaultCurrency);
        if (!field) continue;
        if (++fields > 150) return { rows, error: "A form can have at most 150 fields." };
        if (field.type === "captcha" && ++captchas > 1)
          return { rows, error: "Only one Captcha field is allowed per form." };
        if (!["header", "paragraph", "submit", "captcha"].includes(field.type)) {
          // Names come from the label when left empty, and are made unique.
          let name = field.name || toName(field.label) || field.type;
          const base = name;
          for (let index = 2; names.has(name); index++) name = `${base}_${index}`;
          names.add(name);
          field.name = name;
        }
        column.fields.push(field);
      }
      columns.push(column);
    }
    if (columns.length > 0)
      rows.push({
        id: /^[\w-]{3,60}$/.test(String(rawRow.id)) ? String(rawRow.id) : formId("row"),
        type: "row-layout",
        columns,
      });
  }
  return { rows };
}
