import "server-only";
import { plainText, richText } from "@/lib/security/sanitize";
import { safeClassName, safeImage, safeLink } from "@/lib/builder/render-utils";
import type { ListItem, PropValue } from "@/lib/builder/types";
import { hrefKey, type ThemeField } from "./types";

/** A path inside the theme folder, such as "assets/img/hero.jpg". */
const THEME_PATH = /^(?!.*\.\.)(?![a-z][\w+.-]*:)(?!\/\/)[\w@./%-]+(\?[\w=&.-]*)?(#[\w-]*)?$/i;

/** Images: the media library, https, or a file shipped with the theme. */
export function themeImage(value: unknown): string {
  const text = String(value ?? "").trim();
  return safeImage(text) || (THEME_PATH.test(text) && !text.startsWith("/") ? text : "");
}

/** Links: what safeLink allows, plus pages of the template such as "about.html". */
export function themeLink(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (THEME_PATH.test(text) && !text.startsWith("/")) return text;
  return safeLink(text);
}

const plain = (value: unknown, max = 2000) => plainText(String(value ?? "").slice(0, max));

function cleanValue(field: ThemeField, value: unknown): string | boolean {
  switch (field.kind) {
    case "rich":
      // The theme's own markup is trusted as is; anything typed in the editor is cleaned.
      return value === field.defaultValue
        ? String(value)
        : richText(String(value ?? "").slice(0, 50000));
    case "image":
    case "bg":
      return themeImage(value);
    case "class":
      return safeClassName(value);
    case "optional":
      return value !== false;
    case "slider":
      return /^[a-z0-9-]{1,100}$/.test(String(value ?? "")) ? String(value) : "";
    case "form":
      return /^[a-z0-9-]{1,120}$/.test(String(value ?? "")) ? String(value) : "";
    default:
      return plain(value);
  }
}

function cleanRow(fields: ThemeField[], input: Record<string, unknown>): ListItem {
  const row: ListItem = {};
  for (const field of fields) {
    if (field.kind === "list") continue;
    row[field.name] = cleanValue(field, input[field.name] ?? field.defaultValue);
    if (field.kind === "link")
      row[hrefKey(field.name)] = themeLink(input[hrefKey(field.name)] ?? field.hrefDefault ?? "#");
  }
  return row;
}

/** Keeps only the fields a theme section has, each cleaned for its kind. Missing values get the theme's default. */
export function cleanThemeProps(
  fields: ThemeField[],
  input: Record<string, unknown> | undefined | null,
): Record<string, PropValue> {
  const safeInput =
    input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const props: Record<string, PropValue> = {};
  for (const field of fields) {
    if (field.kind === "list") {
      const rows = Array.isArray(safeInput[field.name])
        ? (safeInput[field.name] as unknown[])
        : (field.defaultValue as unknown[]);
      props[field.name] = rows
        .slice(0, 50)
        .filter(
          (row): row is Record<string, unknown> =>
            typeof row === "object" && row !== null && !Array.isArray(row),
        )
        .map((row) => cleanRow(field.fields ?? [], row));
      continue;
    }
    props[field.name] = cleanValue(
      field,
      field.name in safeInput ? safeInput[field.name] : field.defaultValue,
    );
    if (field.kind === "link")
      props[hrefKey(field.name)] = themeLink(
        safeInput[hrefKey(field.name)] ?? field.hrefDefault ?? "#",
      );
  }
  return props;
}

/** The theme's own starting values for a section. */
export function defaultThemeProps(fields: ThemeField[]): Record<string, PropValue> {
  return cleanThemeProps(fields, {});
}
