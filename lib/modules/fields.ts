/**
 * Module Builder data, shared by the builder (browser) and the server.
 *
 * A module's form is a list of columns (widths in twelfths). Each column holds sections
 * (cards with a title), each section holds rows, and each row holds cells; a cell holds one
 * field or is empty.
 */
export type ModuleFieldType =
  | "button"
  | "input"
  | "dropdown"
  | "textarea"
  | "datepicker"
  | "attachment"
  | "category"
  | "ckeditor"
  | "radio"
  | "checkbox"
  | "region"
  | "switch";

export type InputType = "text" | "number" | "email" | "url" | "tel" | "password";
export type AttachmentType = "image" | "images" | "documents" | "audio" | "video";
export type PredefinedSource = "admins" | "statuses" | "currencies" | "languages" | "module";
export type RegionLevel = "country" | "state" | "city";

export interface ModuleOption {
  key: string;
  value: string;
}

export interface ModuleField {
  id: string;
  type: ModuleFieldType;
  /** Title shown above the field (and as the placeholder). */
  label: string;
  /** Key the value is saved under. Lowercase letters, numbers and "_". */
  name: string;
  description: string;
  class_name: string;
  html_id: string;
  default_value: string;
  required: boolean;
  /** Shown as a column in the record list. */
  show_column: boolean;
  /** Matched by the search box of the record list. */
  enable_search: boolean;
  /** Input */
  input_type?: InputType;
  max_digits?: number;
  allow_negative?: boolean;
  /** Dropdown */
  dropdown_type?: "custom" | "predefined";
  /** Dropdown, Category and Region: more than one value. */
  multiple?: boolean;
  /** Dropdown (custom), Radio Group and Checkbox List. */
  options?: ModuleOption[];
  /** Dropdown (predefined). */
  source?: PredefinedSource;
  /** Dropdown with source "module": slug of the other module. */
  source_module?: string;
  /** Attachment */
  attachment_type?: AttachmentType;
  max_size_kb?: number;
  mime_types?: string[];
  /** Category: which type of categories (Master → Category). */
  category_type?: string;
  /** Category and Region: shown as a tree of tick boxes or as a dropdown with tags. */
  display?: "tree" | "tag";
  /** Region */
  region_levels?: RegionLevel[];
  /** Datepicker */
  disable_past?: boolean;
  /** Button */
  button_type?: "default" | "link";
  link?: string;
}

export interface ModuleCell {
  id: string;
  size: number;
  field: ModuleField | null;
}

export interface ModuleRow {
  id: string;
  cells: ModuleCell[];
}

export interface ModuleSection {
  id: string;
  title: string;
  rows: ModuleRow[];
}

export interface ModuleColumn {
  id: string;
  size: number;
  sections: ModuleSection[];
}

/** One column of the record list. `children` are shown stacked in the same cell. */
export interface ListColumn {
  name: string;
  show: boolean;
  children: string[];
}

export const MODULE_CATEGORIES = [
  { value: "cms", label: "CMS" },
  { value: "users", label: "Users" },
  { value: "builders", label: "Builders" },
  { value: "configuration", label: "Configuration" },
] as const;

export type ModuleCategory = (typeof MODULE_CATEGORIES)[number]["value"];

export const MODULE_TYPES = [
  { value: "multi_page", label: "Multi Page", hint: "Many records: a list, Add New and Trash." },
  { value: "single_page", label: "Single Page", hint: "One record only, edited on one screen (for example contact details)." },
] as const;

export type ModuleType = (typeof MODULE_TYPES)[number]["value"];

/** The tiles of the "Add Field" window, in the reference order. */
export const FIELD_PALETTE: Array<{ type: ModuleFieldType; label: string; icon: string; hint: string }> = [
  { type: "button", label: "Button", icon: "hand-index", hint: "A link button on the form" },
  { type: "input", label: "Input", icon: "input-cursor-text", hint: "Text, number, email, link, phone" },
  { type: "dropdown", label: "Dropdown", icon: "menu-button-wide", hint: "Your options or a list from the system" },
  { type: "textarea", label: "Textarea", icon: "textarea-t", hint: "Several lines of text" },
  { type: "datepicker", label: "Datepicker", icon: "calendar3", hint: "A date" },
  { type: "attachment", label: "Attachment", icon: "paperclip", hint: "Images, documents, audio or video" },
  { type: "category", label: "Category", icon: "diagram-3", hint: "Categories from Master → Category" },
  { type: "ckeditor", label: "Ckeditor", icon: "file-richtext", hint: "Formatted text with images" },
  { type: "radio", label: "Radio Group", icon: "ui-radios", hint: "Choose one" },
  { type: "checkbox", label: "Checkbox List", icon: "ui-checks", hint: "Choose any" },
  { type: "region", label: "Region", icon: "globe2", hint: "Country, state and city" },
  { type: "switch", label: "Switch", icon: "toggle-on", hint: "Yes or no" },
];

export const INPUT_TYPES: Array<{ value: InputType; label: string }> = [
  { value: "text", label: "Text" },
  { value: "number", label: "Number" },
  { value: "email", label: "Email" },
  { value: "url", label: "URL" },
  { value: "tel", label: "Phone" },
  { value: "password", label: "Password" },
];

export const ATTACHMENT_TYPES: Array<{ value: AttachmentType; label: string }> = [
  { value: "image", label: "Single Image" },
  { value: "images", label: "Multiple Images" },
  { value: "documents", label: "Documents" },
  { value: "audio", label: "Single Audio File" },
  { value: "video", label: "Single Video File" },
];

export const PREDEFINED_SOURCES: Array<{ value: PredefinedSource; label: string }> = [
  { value: "admins", label: "Admins (Team)" },
  { value: "statuses", label: "Statuses" },
  { value: "currencies", label: "Currency" },
  { value: "languages", label: "Languages" },
  { value: "module", label: "Records of another module" },
];

/** Allowed file types per attachment type, offered in "Allowed Types (MIME Types)". */
export const MIME_CHOICES: Record<AttachmentType, string[]> = {
  image: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml", "image/avif"],
  images: ["image/jpeg", "image/png", "image/webp", "image/gif", "image/svg+xml", "image/avif"],
  documents: [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/vnd.ms-excel",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "text/plain",
    "text/csv",
    "application/zip",
  ],
  audio: ["audio/mpeg", "audio/wav", "audio/ogg", "audio/mp4", "audio/aac", "audio/webm"],
  video: ["video/mp4", "video/webm", "video/ogg", "video/quicktime"],
};

export const MAX_SIZES_KB = [256, 512, 1024, 2048, 5120, 10240, 20480, 51200];

/** Names the system uses for its own columns; a field cannot take them. */
export const RESERVED_NAMES = ["_id", "id", "slug", "status", "created_at", "updated_at", "deleted_at", "module", "data"];

/** Fields that hold a value (a Button only decorates the form). */
export const VALUE_TYPES: ModuleFieldType[] = FIELD_PALETTE.map((item) => item.type).filter((type) => type !== "button");

/** Fields whose value can be used to build the record's address ("Dynamic Slug Key"). */
export const isSlugSource = (field: ModuleField) =>
  field.type === "input" && (field.input_type ?? "text") === "text";

/** Fields the search box can look in: plain text values. */
export const isSearchable = (field: ModuleField) =>
  (field.type === "input" && field.input_type !== "password") || field.type === "textarea" || field.type === "ckeditor";

export const moduleId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

/** "Contact Email" → "contact_email". */
export const fieldNameFrom = (label: string) =>
  label
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/^(\d)/, "f_$1")
    .slice(0, 50);

export function newField(type: ModuleFieldType): ModuleField {
  const base: ModuleField = {
    id: moduleId("field"),
    type,
    label: "",
    name: "",
    description: "",
    class_name: "",
    html_id: "",
    default_value: "",
    required: false,
    show_column: type !== "ckeditor" && type !== "radio" && type !== "button",
    enable_search: false,
  };
  switch (type) {
    case "input":
      return { ...base, input_type: "text", max_digits: 10, allow_negative: false };
    case "dropdown":
      return { ...base, dropdown_type: "custom", multiple: false, options: [] };
    case "radio":
    case "checkbox":
      return { ...base, options: [] };
    case "datepicker":
      return { ...base, disable_past: true };
    case "attachment":
      return { ...base, attachment_type: "image", max_size_kb: 2048, mime_types: [...MIME_CHOICES.image] };
    case "category":
      return { ...base, category_type: "", display: "tree", multiple: true };
    case "region":
      return { ...base, display: "tag", multiple: false, region_levels: ["country", "state", "city"] };
    case "button":
      return { ...base, label: "Button", button_type: "link", link: "" };
    default:
      return base;
  }
}

export function newRow(sizes: number[] = [12]): ModuleRow {
  return { id: moduleId("row"), cells: sizes.map((size) => ({ id: moduleId("cell"), size, field: null })) };
}

export function newSection(title = "Auto Generated"): ModuleSection {
  return { id: moduleId("section"), title, rows: [newRow()] };
}

export function newColumn(size: number): ModuleColumn {
  return { id: moduleId("column"), size, sections: [newSection()] };
}

/** A new module starts with two half-width columns, as on the reference. */
export const starterLayout = (): ModuleColumn[] => [newColumn(6), newColumn(6)];

export const ROW_LAYOUTS: Array<{ label: string; sizes: number[] }> = [
  { label: "12", sizes: [12] },
  { label: "6 / 6", sizes: [6, 6] },
  { label: "4 / 4 / 4", sizes: [4, 4, 4] },
  { label: "3 / 9", sizes: [3, 9] },
  { label: "9 / 3", sizes: [9, 3] },
];

/** Every field of the layout, in reading order. */
export function allFields(columns: ModuleColumn[]): ModuleField[] {
  return columns.flatMap((column) =>
    column.sections.flatMap((section) =>
      section.rows.flatMap((row) => row.cells.flatMap((cell) => (cell.field ? [cell.field] : []))),
    ),
  );
}

/** Fields that hold a value, in reading order. */
export const valueFields = (columns: ModuleColumn[]) => allFields(columns).filter((field) => field.type !== "button");

export const fieldTitle = (field: Pick<ModuleField, "label" | "name">) =>
  field.label || field.name.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

/** List columns added by the system, after the module's own fields. */
export const SYSTEM_COLUMNS = [
  { name: "created_at", label: "Created", show: true },
  { name: "updated_at", label: "Updated", show: false },
  { name: "status", label: "Status", show: true },
] as const;

/**
 * The list columns after the fields changed: kept columns keep their place and choice, columns
 * of removed fields go, new fields are added (shown when the field says "Show Column").
 */
export function mergeListColumns(
  previous: ListColumn[],
  fields: ModuleField[],
  options: { status: boolean },
): ListColumn[] {
  const available = new Map<string, boolean>();
  for (const field of fields) available.set(field.name, field.show_column);
  for (const column of SYSTEM_COLUMNS)
    if (column.name !== "status" || options.status) available.set(column.name, column.show);

  const used = new Set<string>();
  const out: ListColumn[] = [];
  for (const column of previous) {
    if (!available.has(column.name) || used.has(column.name)) continue;
    used.add(column.name);
    const children = column.children.filter((child) => available.has(child) && !used.has(child)).slice(0, 2);
    children.forEach((child) => used.add(child));
    out.push({ name: column.name, show: column.show, children });
  }
  for (const [name, show] of available) if (!used.has(name)) out.push({ name, show, children: [] });
  return out;
}

/** Label of a list column: the field's title, or the system column's name. */
export function columnLabel(name: string, fields: ModuleField[]): string {
  const field = fields.find((item) => item.name === name);
  if (field) return fieldTitle(field);
  return SYSTEM_COLUMNS.find((column) => column.name === name)?.label ?? name;
}

/** Region types of Master → Region grouped into the three levels a Region field offers. */
export const regionLevelOf = (type: string): RegionLevel | null =>
  type === "country" ? "country" : type === "state" || type === "province" ? "state" : type === "city" || type === "district" ? "city" : null;
