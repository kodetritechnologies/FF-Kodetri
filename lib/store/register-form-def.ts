/**
 * Customer Register Form: extra fields the admin asks at customer sign-up.
 * Pure code (no database), shared by the admin screen, the website forms and the API.
 */

export const REGISTER_FORM_SETTING = "customer-register-form";
export const MAX_REGISTER_FIELDS = 15;
export const MAX_FIELD_OPTIONS = 30;

export const REGISTER_FIELD_TYPES = [
  { value: "text", label: "Text" },
  { value: "textarea", label: "Paragraph" },
  { value: "number", label: "Number" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Phone" },
  { value: "date", label: "Date" },
  { value: "select", label: "Dropdown" },
  { value: "radio", label: "Radio buttons" },
  { value: "checkbox", label: "Checkboxes (pick many)" },
  { value: "agree", label: "Single checkbox (\"I agree\")" },
] as const;

export type RegisterFieldType = (typeof REGISTER_FIELD_TYPES)[number]["value"];

export interface RegisterField {
  label: string;
  key: string;
  type: RegisterFieldType;
  options: string[];
  required: boolean;
  placeholder: string;
  /** Shown (and editable) on the customer's profile page. */
  show_on_profile: boolean;
}

export type ExtraValue = string | number | boolean | string[];

const TYPES = new Set<string>(REGISTER_FIELD_TYPES.map((row) => row.value));
const RESERVED = new Set(["name", "email", "phone", "password", "confirm", "marketing", "next", "gender", "date_of_birth"]);

export const hasOptions = (type: string) => type === "select" || type === "radio" || type === "checkbox";

/** "Company Name" → "company_name". */
export function fieldKey(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);
}

const strip = (value: unknown, max: number) =>
  String(value ?? "")
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u001f]/g, " ")
    .trim()
    .slice(0, max);

/** Cleans a list sent by the admin screen. Returns the error to show, or the fields to save. */
export function cleanRegisterFields(input: unknown): { error: string } | { fields: RegisterField[] } {
  if (!Array.isArray(input)) return { error: "Nothing to save." };
  if (input.length > MAX_REGISTER_FIELDS) return { error: `You can add up to ${MAX_REGISTER_FIELDS} fields.` };
  const fields: RegisterField[] = [];
  const keys = new Set<string>();
  for (const [index, row] of input.entries()) {
    if (typeof row !== "object" || row === null) return { error: "Nothing to save." };
    const item = row as Record<string, unknown>;
    const label = strip(item.label, 100);
    if (!label) return { error: `Field ${index + 1}: please enter a label.` };
    const key = fieldKey(strip(item.key, 40) || label);
    if (!key) return { error: `"${label}": the key may only use a-z, 0-9 and _.` };
    if (RESERVED.has(key)) return { error: `"${label}": the key "${key}" is used by the standard form. Choose another.` };
    if (keys.has(key)) return { error: `Two fields use the key "${key}". Each key must be unique.` };
    keys.add(key);
    const type = String(item.type ?? "text");
    if (!TYPES.has(type)) return { error: `"${label}": choose a field type.` };
    const options = hasOptions(type)
      ? [...new Set((Array.isArray(item.options) ? item.options : String(item.options ?? "").split("\n")).map((option) => strip(option, 100)).filter(Boolean))].slice(0, MAX_FIELD_OPTIONS)
      : [];
    if (hasOptions(type) && options.length === 0) return { error: `"${label}": add at least one option.` };
    fields.push({
      label,
      key,
      type: type as RegisterFieldType,
      options,
      required: item.required === true,
      placeholder: strip(item.placeholder, 150),
      show_on_profile: item.show_on_profile === true,
    });
  }
  return { fields };
}

/** Form field name of an extra field on the website forms. */
export const extraInputName = (key: string) => `x_${key}`;
export const extraOptionName = (key: string, index: number) => `x_${key}__${index}`;

/** Reads the raw answers of these fields from a website form. */
export function extraFromForm(fields: RegisterField[], form: FormData): Record<string, unknown> {
  const json = form.get("extra_json");
  if (typeof json === "string" && json) {
    try {
      const parsed: unknown = JSON.parse(json);
      return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};
    } catch {
      return {};
    }
  }
  const raw: Record<string, unknown> = {};
  for (const field of fields) {
    if (field.type === "checkbox") raw[field.key] = field.options.filter((_, index) => form.get(extraOptionName(field.key, index)) === "on");
    else if (field.type === "agree") raw[field.key] = form.get(extraInputName(field.key)) === "on";
    else raw[field.key] = String(form.get(extraInputName(field.key)) ?? "");
  }
  return raw;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+?[0-9 ()-]{6,20}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Checks the answers (required, type, options). Unknown keys are dropped.
 * Returns the first problem with the field key, or the clean values to save.
 */
export function validateExtra(fields: RegisterField[], raw: unknown): { error: string; key: string } | { values: Record<string, ExtraValue> } {
  const input = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const values: Record<string, ExtraValue> = {};
  for (const field of fields) {
    const given = input[field.key];
    const fail = (message: string) => ({ error: message, key: field.key });
    if (field.type === "agree") {
      const yes = given === true || ["on", "1", "true", "yes"].includes(String(given ?? "").toLowerCase());
      if (field.required && !yes) return fail(`Please tick "${field.label}".`);
      values[field.key] = yes;
      continue;
    }
    if (field.type === "checkbox") {
      const list = (Array.isArray(given) ? given : String(given ?? "").split(",")).map((item) => String(item).trim()).filter(Boolean);
      const unknown = list.find((item) => !field.options.includes(item));
      if (unknown) return fail(`"${unknown}" is not a choice of "${field.label}".`);
      if (field.required && list.length === 0) return fail(`Please choose at least one option for "${field.label}".`);
      values[field.key] = [...new Set(list)];
      continue;
    }
    const text = strip(Array.isArray(given) ? given[0] : given, field.type === "textarea" ? 2000 : 250);
    if (!text) {
      if (field.required) return fail(`Please fill in "${field.label}".`);
      values[field.key] = "";
      continue;
    }
    if (field.type === "number") {
      const number = Number(text);
      if (!Number.isFinite(number)) return fail(`"${field.label}" must be a number.`);
      values[field.key] = number;
      continue;
    }
    if (field.type === "email" && !EMAIL.test(text)) return fail(`"${field.label}" must be a valid email address.`);
    if (field.type === "phone" && !PHONE.test(text)) return fail(`"${field.label}" must be a valid phone number.`);
    if (field.type === "date" && (!DATE.test(text) || Number.isNaN(Date.parse(text)))) return fail(`"${field.label}" must be a date (YYYY-MM-DD).`);
    if ((field.type === "select" || field.type === "radio") && !field.options.includes(text)) return fail(`Please choose a valid option for "${field.label}".`);
    values[field.key] = text;
  }
  return { values };
}

/** An answer as plain text, for admin pages and lists. */
export function extraText(field: RegisterField | undefined, value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (Array.isArray(value)) return value.map(String).join(", ");
  if (typeof value === "boolean" || field?.type === "agree") return value === true ? "Yes" : "No";
  return String(value);
}
