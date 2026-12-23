/**
 * Page builder data. A page is a list of sections; a section holds columns; a column holds
 * blocks. Everything is plain JSON so it can be stored on the page and sent to the browser.
 */

export type Device = "desktop" | "tablet" | "mobile";

/** Spacing and colours every block, column and section can have. */
export interface BoxStyle {
  /** Margin above/below in rem (0–10). */
  marginTop: number;
  marginBottom: number;
  /** Inner padding in rem (0–10). */
  paddingY: number;
  paddingX: number;
  background: string;
  color: string;
  /** Rounded corners in px (0–40). */
  radius: number;
  /** Extra CSS class names typed by the editor. */
  className: string;
  hideOn: Device[];
}

/** One row of a repeating list (theme sections), keyed by sub-field name. */
export type ListItem = Record<string, string | boolean>;

export type PropValue = string | number | boolean | string[] | ListItem[];

export interface Block {
  id: string;
  type: string;
  props: Record<string, PropValue>;
  style: BoxStyle;
}

export interface Column {
  id: string;
  /** Width in twelfths for each device. */
  width: Record<Device, number>;
  /** Vertical alignment of the column's content. */
  align: "start" | "center" | "end";
  style: BoxStyle;
  blocks: Block[];
}

/** A section taken from the active theme: its file and the values typed into its fields. */
export interface ThemeSectionData {
  /** "theme:<file name without .html>" */
  type: string;
  props: Record<string, PropValue>;
}

export interface Section {
  id: string;
  /** "boxed" keeps content in the page width; "full" spans the whole screen. */
  layout: "boxed" | "full";
  backgroundImage: string;
  /** Dark overlay over the background image, 0–80 (%). */
  overlay: number;
  /** Space between columns in rem (0–5). */
  gap: number;
  verticalAlign: "start" | "center" | "end" | "stretch";
  minHeight: number;
  style: BoxStyle;
  columns: Column[];
  /** Set for theme sections; they have no columns or blocks of their own. */
  theme?: ThemeSectionData;
  /**
   * Set when the section is a shared section (one design used on several pages). The page keeps
   * a copy; the website shows the shared section's current content.
   */
  shared?: { id: string; name: string };
}

export const LIMITS = {
  sections: 100,
  columns: 6,
  blocksPerColumn: 60,
  textLength: 50_000,
} as const;

export const emptyStyle = (overrides: Partial<BoxStyle> = {}): BoxStyle => ({
  marginTop: 0,
  marginBottom: 0,
  paddingY: 0,
  paddingX: 0,
  background: "",
  color: "",
  radius: 0,
  className: "",
  hideOn: [],
  ...overrides,
});

export function newId(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}
