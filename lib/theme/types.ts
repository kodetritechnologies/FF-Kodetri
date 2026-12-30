/**
 * Themes are plain HTML marked up with data- attributes (see themes/README.md).
 * These types describe what the system reads out of a theme; they are plain JSON so the
 * editor in the browser can use them.
 */

export type ThemeFieldKind =
  | "text"
  | "rich"
  | "image"
  | "bg"
  | "link"
  | "class"
  | "optional"
  | "list"
  /** Which slider from CMS → Slider fills a data-source="slider" element (its slug). */
  | "slider"
  /** Which form from Form Builder fills a data-source="form" element (its slug). */
  | "form";

export interface ThemeField {
  /** Name from the attribute, e.g. data-edit="title" → "title". */
  name: string;
  kind: ThemeFieldKind;
  /** Label shown in the editor (from data-label, else made from the name). */
  label: string;
  /**
   * Starting value taken from the theme's own HTML. Links keep the text here and the
   * address in `hrefDefault`; lists keep one entry per item already in the HTML.
   */
  defaultValue: string | boolean | Array<Record<string, string | boolean>>;
  hrefDefault?: string;
  /** Sub-fields of each list item. */
  fields?: ThemeField[];
}

export interface ThemeSectionDef {
  /** Block type used in page layouts: "theme:<file name without .html>". */
  type: string;
  file: string;
  name: string;
  icon: string;
  category: string;
  fields: ThemeField[];
}

export interface ThemeDataConfig {
  products?: boolean | { limit?: number; category?: string; includeVariants?: boolean };
  modules?: string[];
  faqs?: string[];
  sliders?: string[];
  blogs?: boolean | { limit?: number };
  categories?: boolean | string | string[];
  brands?: boolean;
  plans?: boolean;
  site?: boolean;
}

export interface ThemeInfo {
  id: string;
  name: string;
  version: string;
  author: string;
  css: string[];
  js: string[];
  data?: ThemeDataConfig;
}

/** Prop key that holds a link field's address. The link's text is stored under the field name. */
export const hrefKey = (name: string) => `${name}__href`;

/** Section template file name for a theme section type (e.g. "theme:about" -> "about.html"). */
export function themeSectionFile(type: string, file?: string | null): string {
  if (file) return file;
  return `${type.replace(/^theme:/, "")}.html`;
}

export function labelFor(name: string): string {
  return name
    .replace(/[_-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/^\w/, (letter) => letter.toUpperCase());
}
