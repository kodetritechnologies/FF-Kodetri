/**
 * Form Builder data: a form is a list of rows, each row has columns (widths in twelfths),
 * each column holds fields. Plain data, shared by the builder (browser) and the server.
 */
export type FormFieldType =
  | "text"
  | "email"
  | "tel"
  | "url"
  | "password"
  | "number"
  | "textarea"
  | "date"
  | "time"
  | "datetime-local"
  | "month"
  | "week"
  | "select"
  | "radio"
  | "checkbox"
  | "autocomplete"
  | "fileupload"
  | "image"
  | "hidden"
  | "color"
  | "captcha"
  | "header"
  | "paragraph"
  | "price"
  | "total"
  | "submit";

export interface FormOption {
  label: string;
  value: string;
  price?: string;
}

export interface FormField {
  id: string;
  type: FormFieldType;
  name: string;
  label: string;
  placeholder: string;
  required: boolean;
  field_id: string;
  field_class: string;
  searchable: boolean;
  allow_export: boolean;
  /** textarea */
  rows?: number;
  /** number, price */
  min?: string;
  max?: string;
  step?: string;
  /** fileupload, image */
  accept?: string;
  multiple?: boolean;
  /** hidden, color, submit (button text) */
  value?: string;
  /** select, radio, checkbox, autocomplete */
  options?: FormOption[];
  /** Dynamic options source, e.g. "categories:tour" or "categories:all". */
  options_source?: string;
  enable_prices?: boolean;
  /** price, total and priced options */
  currency?: string;
  /** header: h1–h6 */
  subtype?: string;
  /** header, paragraph */
  content?: string;
  /** captcha */
  captcha_action?: string;
}

export interface FormColumn {
  id: string;
  width: number;
  fields: FormField[];
}

export interface FormRow {
  id: string;
  type: "row-layout";
  columns: FormColumn[];
}

/** The field palette of the builder, grouped as on the reference screen. */
export const FIELD_PALETTE: Array<{
  group: string;
  items: Array<{ type: FormFieldType | "row-layout"; label: string; icon: string }>;
}> = [
  {
    group: "Layout",
    items: [{ type: "row-layout", label: "Row / Column Layout", icon: "columns-gap" }],
  },
  {
    group: "Basic Inputs",
    items: [
      { type: "text", label: "Text Field", icon: "input-cursor-text" },
      { type: "textarea", label: "Text Area", icon: "textarea-resize" },
      { type: "number", label: "Number Field", icon: "hash" },
      { type: "email", label: "Email Field", icon: "envelope" },
      { type: "tel", label: "Phone Field", icon: "telephone" },
      { type: "url", label: "Website URL", icon: "link-45deg" },
      { type: "password", label: "Password", icon: "key" },
    ],
  },
  {
    group: "Date & Time",
    items: [
      { type: "date", label: "Date", icon: "calendar" },
      { type: "time", label: "Time", icon: "clock" },
      { type: "datetime-local", label: "Date & Time", icon: "calendar-event" },
    ],
  },
  {
    group: "Selection Fields",
    items: [
      { type: "select", label: "Dropdown", icon: "menu-button-wide" },
      { type: "radio", label: "Radio Group", icon: "ui-radios-grid" },
      { type: "checkbox", label: "Checkbox Group", icon: "ui-checks-grid" },
      { type: "autocomplete", label: "Search and Select", icon: "search" },
    ],
  },
  {
    group: "Special",
    items: [
      { type: "fileupload", label: "File Upload", icon: "upload" },
      { type: "image", label: "Image Upload", icon: "image" },
      { type: "color", label: "Color", icon: "palette" },
      { type: "hidden", label: "Hidden Field", icon: "eye-slash" },
      { type: "captcha", label: "Captcha", icon: "shield-check" },
    ],
  },
  {
    group: "Content",
    items: [
      { type: "header", label: "Header", icon: "type-h1" },
      { type: "paragraph", label: "Paragraph", icon: "text-paragraph" },
    ],
  },
  {
    group: "Pricing",
    items: [
      { type: "price", label: "Price", icon: "currency-rupee" },
      { type: "total", label: "Total", icon: "calculator" },
    ],
  },
  { group: "Buttons", items: [{ type: "submit", label: "Submit Button", icon: "check-circle" }] },
];

const DEFAULT_LABELS: Record<FormFieldType, string> = {
  text: "Text Field",
  email: "Email Address",
  tel: "Phone Number",
  url: "Website URL",
  password: "Password",
  number: "Number",
  textarea: "Text Area",
  date: "Date",
  time: "Time",
  "datetime-local": "Date & Time",
  month: "Month",
  week: "Week",
  select: "Select Option",
  radio: "Choose Option",
  checkbox: "Select Options",
  autocomplete: "Search and Select",
  fileupload: "Upload File",
  image: "Upload Image",
  hidden: "Hidden Field",
  color: "Choose Color",
  captcha: "Captcha",
  header: "Header",
  paragraph: "Paragraph",
  price: "Price",
  total: "Total Amount",
  submit: "Submit",
};

/** Field types that hold a visitor's answer (saved, listed and exported). */
export const VALUE_TYPES: FormFieldType[] = [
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
  "price",
  "total",
];
export const FILE_TYPES: FormFieldType[] = ["fileupload", "image"];
export const SEARCHABLE_TYPES: FormFieldType[] = ["text", "number", "email", "tel", "url"];
export const OPTION_TYPES: FormFieldType[] = ["select", "radio", "checkbox", "autocomplete"];

let counter = 0;
export const formId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}`;

export function newField(type: FormFieldType, defaultCurrency = "INR"): FormField {
  const id = formId("field");
  const field: FormField = {
    id,
    type,
    name: "",
    label: DEFAULT_LABELS[type],
    placeholder: "",
    required: false,
    field_id: "",
    field_class: "",
    searchable: false,
    allow_export: true,
  };
  if (["text", "email", "tel", "url", "password"].includes(type))
    field.placeholder = `Enter ${DEFAULT_LABELS[type].toLowerCase()}...`;
  if (type === "textarea") Object.assign(field, { placeholder: "Enter text...", rows: 3 });
  if (type === "number")
    Object.assign(field, { placeholder: "Enter number...", min: "", max: "", step: "" });
  if (type === "fileupload") Object.assign(field, { accept: "", multiple: false });
  if (type === "image") Object.assign(field, { accept: "image/*", multiple: false });
  if (type === "hidden") field.value = "";
  if (type === "color") field.value = "#000000";
  if (type === "submit") Object.assign(field, { value: "Submit", label: "Submit" });
  if (type === "price") Object.assign(field, { placeholder: "0.00", currency: defaultCurrency, min: "0" });
  if (type === "total") field.currency = defaultCurrency;
  if (type === "header") Object.assign(field, { subtype: "h3", content: "Header Text" });
  if (type === "paragraph") field.content = "Paragraph text goes here...";
  if (type === "captcha") field.captcha_action = "submit";
  if (OPTION_TYPES.includes(type))
    Object.assign(field, {
      currency: defaultCurrency,
      enable_prices: false,
      options_source: "",
      options: [
        { label: "Option 1", value: "option-1" },
        { label: "Option 2", value: "option-2" },
      ],
    });
  return field;
}

export function newRow(widths: number[] = [6, 6]): FormRow {
  return {
    id: formId("row"),
    type: "row-layout",
    columns: widths.map((width) => ({ id: formId("col"), width, fields: [] })),
  };
}

/** Every field of a form, in order. */
export const allFields = (rows: FormRow[]) =>
  rows.flatMap((row) => row.columns.flatMap((column) => column.fields));

/** The name a field's answer is saved under: its Field Name, or its id. */
export const fieldKey = (field: FormField) => field.name || field.id;

export const fieldLabel = (field: FormField) => field.label || field.name || field.id;
