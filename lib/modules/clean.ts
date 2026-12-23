import "server-only";
import { plainText } from "@/lib/security/sanitize";
import {
  ATTACHMENT_TYPES,
  FIELD_PALETTE,
  INPUT_TYPES,
  MAX_SIZES_KB,
  MIME_CHOICES,
  PREDEFINED_SOURCES,
  RESERVED_NAMES,
  type AttachmentType,
  type ModuleColumn,
  type ModuleField,
  type ModuleFieldType,
  type ModuleOption,
  type RegionLevel,
} from "./fields";

const isRow = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown, max: number) => plainText(String(value ?? "")).slice(0, max);
const id = (value: unknown, prefix: string) => {
  const raw = String(value ?? "").replace(/[^\w-]/g, "").slice(0, 40);
  return raw || `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
};
const size = (value: unknown, min: number, fallback: number) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.min(12, Math.max(min, number)) : fallback;
};
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;

export const FIELD_NAME = /^[a-z][a-z0-9_]{0,49}$/;

function cleanOptions(value: unknown): ModuleOption[] {
  const seen = new Set<string>();
  const out: ModuleOption[] = [];
  for (const item of list(value).slice(0, 200)) {
    if (!isRow(item)) continue;
    const key = text(item.key, 100);
    const label = text(item.value, 200) || key;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push({ key, value: label });
  }
  return out;
}

function cleanField(raw: Record<string, unknown>, problems: string[]): ModuleField | null {
  const type = raw.type as ModuleFieldType;
  if (!FIELD_PALETTE.some((item) => item.type === type)) return null;
  const field: ModuleField = {
    id: id(raw.id, "field"),
    type,
    label: text(raw.label, 150),
    name: String(raw.name ?? "").trim().toLowerCase().slice(0, 50),
    description: text(raw.description, 300),
    class_name: String(raw.class_name ?? "")
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120),
    html_id: String(raw.html_id ?? "")
      .replace(/[^\w-]/g, "")
      .slice(0, 60),
    default_value: text(raw.default_value, 500),
    required: raw.required === true,
    show_column: raw.show_column === true,
    enable_search: raw.enable_search === true,
  };
  const title = field.label || "A field";

  if (type === "button") {
    field.name = field.name && FIELD_NAME.test(field.name) ? field.name : "";
    field.required = false;
    field.show_column = false;
    field.button_type = pick(raw.button_type, ["default", "link"] as const, "link");
    const link = String(raw.link ?? "").trim().slice(0, 500);
    field.link = /^(https?:\/\/|\/|#|mailto:|tel:)/i.test(link) ? link : "";
    if (!field.label) problems.push("Button text is required");
    if (field.button_type === "link" && !field.link) problems.push(`"${title}": Custom link is required for link type`);
    return field;
  }

  if (!field.label) problems.push("Every field needs a Title");
  if (!field.name) problems.push(`"${title}": Enter Name`);
  else if (!FIELD_NAME.test(field.name))
    problems.push(`"${title}": the Name may only use lowercase letters, numbers and _ and must start with a letter`);
  else if (RESERVED_NAMES.includes(field.name)) problems.push(`"${title}": the Name "${field.name}" is used by the system`);

  switch (type) {
    case "input": {
      field.input_type = pick(raw.input_type, INPUT_TYPES.map((item) => item.value), "text");
      if (field.input_type === "number") {
        field.max_digits = Math.min(50, Math.max(1, Math.round(Number(raw.max_digits)) || 10));
        field.allow_negative = raw.allow_negative === true;
      }
      if (field.input_type === "password") {
        field.show_column = false;
        field.enable_search = false;
        field.default_value = "";
      }
      break;
    }
    case "dropdown": {
      field.dropdown_type = pick(raw.dropdown_type, ["custom", "predefined"] as const, "custom");
      field.multiple = raw.multiple === true;
      if (field.dropdown_type === "custom") {
        field.options = cleanOptions(raw.options);
        if (field.options.length === 0) problems.push(`"${title}": Add at least one option`);
      } else {
        field.source = pick(raw.source, PREDEFINED_SOURCES.map((item) => item.value), "statuses");
        if (field.source === "module") {
          field.source_module = String(raw.source_module ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "");
          if (!field.source_module) problems.push(`"${title}": Select any Collection`);
        }
      }
      field.enable_search = false;
      break;
    }
    case "radio":
    case "checkbox": {
      field.options = cleanOptions(raw.options);
      if (field.options.length === 0) problems.push(`"${title}": Add at least one option`);
      field.enable_search = false;
      break;
    }
    case "datepicker":
      field.disable_past = raw.disable_past === true;
      field.enable_search = false;
      if (field.default_value && field.default_value !== "today" && !/^\d{4}-\d{2}-\d{2}$/.test(field.default_value))
        field.default_value = "";
      break;
    case "attachment": {
      const attachment = pick(raw.attachment_type, ATTACHMENT_TYPES.map((item) => item.value), "image") as AttachmentType;
      field.attachment_type = attachment;
      const kb = Math.round(Number(raw.max_size_kb));
      field.max_size_kb = MAX_SIZES_KB.includes(kb) ? kb : 2048;
      field.mime_types = list(raw.mime_types)
        .map(String)
        .filter((mime) => MIME_CHOICES[attachment].includes(mime));
      if (field.mime_types.length === 0) problems.push(`"${title}": Select at least one type`);
      field.default_value = "";
      field.enable_search = false;
      break;
    }
    case "category":
      field.category_type = String(raw.category_type ?? "").toLowerCase().trim().slice(0, 50);
      if (!field.category_type) problems.push(`"${title}": choose the Category Options`);
      field.display = pick(raw.display, ["tree", "tag"] as const, "tree");
      field.multiple = raw.multiple === true;
      field.default_value = "";
      field.enable_search = false;
      break;
    case "region": {
      const levels = list(raw.region_levels).filter((level): level is RegionLevel =>
        ["country", "state", "city"].includes(String(level)),
      );
      // Levels go top-down without gaps: a city needs its state, a state its country.
      const order: RegionLevel[] = ["country", "state", "city"];
      const deepest = Math.max(-1, ...levels.map((level) => order.indexOf(level)));
      field.region_levels = order.slice(0, deepest + 1);
      if (field.region_levels.length === 0) problems.push(`"${title}": tick at least Country`);
      field.display = pick(raw.display, ["tree", "tag"] as const, "tag");
      field.multiple = raw.multiple === true;
      field.default_value = "";
      field.enable_search = false;
      break;
    }
    case "switch":
      field.default_value = field.default_value === "yes" ? "yes" : "";
      field.required = false;
      field.enable_search = false;
      break;
    case "textarea":
    case "ckeditor":
      break;
  }
  return field;
}

/**
 * Checks the layout sent by the builder. Returns the cleaned columns, the fields in reading
 * order and a list of problems (empty when the layout can be saved).
 */
export function cleanModuleLayout(input: unknown): {
  columns: ModuleColumn[];
  fields: ModuleField[];
  problems: string[];
} {
  const problems: string[] = [];
  const columns: ModuleColumn[] = [];
  for (const rawColumn of list(input).slice(0, 6)) {
    if (!isRow(rawColumn)) continue;
    const column: ModuleColumn = { id: id(rawColumn.id, "column"), size: size(rawColumn.size, 2, 6), sections: [] };
    for (const rawSection of list(rawColumn.sections).slice(0, 20)) {
      if (!isRow(rawSection)) continue;
      const section = { id: id(rawSection.id, "section"), title: text(rawSection.title, 100) || "Auto Generated", rows: [] as ModuleColumn["sections"][number]["rows"] };
      for (const rawRow of list(rawSection.rows).slice(0, 40)) {
        if (!isRow(rawRow)) continue;
        const cells = list(rawRow.cells)
          .slice(0, 4)
          .filter(isRow)
          .map((cell) => ({
            id: id(cell.id, "cell"),
            size: size(cell.size, 1, 12),
            field: isRow(cell.field) ? cleanField(cell.field, problems) : null,
          }));
        if (cells.length > 0) section.rows.push({ id: id(rawRow.id, "row"), cells });
      }
      column.sections.push(section);
    }
    columns.push(column);
  }

  const fields = columns.flatMap((column) =>
    column.sections.flatMap((section) => section.rows.flatMap((row) => row.cells.flatMap((cell) => (cell.field ? [cell.field] : [])))),
  );
  const names = new Map<string, number>();
  for (const field of fields) if (field.name) names.set(field.name, (names.get(field.name) ?? 0) + 1);
  for (const [name, count] of names)
    if (count > 1) problems.push(`Two fields use the Name "${name}". Each field needs its own Name.`);
  if (columns.length === 0) problems.push("Module must have at least one structure row.");
  else if (!fields.some((field) => field.type !== "button"))
    problems.push("Module must have at least one field (portlet).");
  if (fields.length > 150) problems.push("A module can have up to 150 fields.");
  return { columns, fields, problems: [...new Set(problems)].map((problem) => problem.replace(/^"A field": /, "")) };
}

