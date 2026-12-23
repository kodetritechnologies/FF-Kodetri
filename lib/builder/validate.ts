import "server-only";
import { richText, plainText } from "@/lib/security/sanitize";
import { blockDef } from "./blocks";
import { safeClassName, safeColor, safeImage } from "./render-utils";
import { loadTheme, type LoadedTheme } from "@/lib/theme/loader";
import { cleanThemeProps } from "@/lib/theme/values";
import {
  LIMITS,
  newId,
  type Block,
  type BoxStyle,
  type Column,
  type Device,
  type PropValue,
  type Section,
} from "./types";

const DEVICES: Device[] = ["desktop", "tablet", "mobile"];
// Props whose value is rich text (cleaned HTML) rather than plain text.
const HTML_PROPS = new Set(["html", "code"]);

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const clamp = (value: unknown, min: number, max: number, fallback: number) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const cleanId = (value: unknown) =>
  typeof value === "string" && /^[a-z0-9]{4,24}$/.test(value) ? value : newId();

function cleanStyle(input: unknown): BoxStyle {
  const style = isObject(input) ? input : {};
  return {
    marginTop: clamp(style.marginTop, 0, 10, 0),
    marginBottom: clamp(style.marginBottom, 0, 10, 0),
    paddingY: clamp(style.paddingY, 0, 10, 0),
    paddingX: clamp(style.paddingX, 0, 10, 0),
    background: safeColor(style.background),
    color: safeColor(style.color),
    radius: clamp(style.radius, 0, 40, 0),
    className: safeClassName(style.className),
    hideOn: Array.isArray(style.hideOn)
      ? DEVICES.filter((device) => (style.hideOn as unknown[]).includes(device))
      : [],
  };
}

function cleanProp(name: string, value: unknown, fallback: PropValue): PropValue {
  if (Array.isArray(fallback)) {
    return Array.isArray(value)
      ? value
          .slice(0, 60)
          .map((item) => safeImage(item))
          .filter(Boolean)
      : [];
  }
  if (typeof fallback === "boolean") return value === true;
  if (typeof fallback === "number") return clamp(value, -100000, 100000, fallback);
  const text =
    typeof value === "string" || typeof value === "number" ? String(value) : String(fallback);
  if (HTML_PROPS.has(name)) return richText(text.slice(0, LIMITS.textLength));
  if (["src", "image", "photo"].includes(name)) return safeImage(text);
  return plainText(text.slice(0, 5000)).replace(/&amp;/g, "&");
}

function cleanBlock(input: unknown): Block | null {
  if (!isObject(input) || typeof input.type !== "string") return null;
  const def = blockDef(input.type);
  if (!def) return null;
  const props = isObject(input.props) ? input.props : {};
  const clean: Record<string, PropValue> = {};
  // Only the props a block type knows about are kept.
  for (const [name, fallback] of Object.entries(def.defaults))
    clean[name] = cleanProp(name, props[name], fallback);
  return { id: cleanId(input.id), type: def.type, props: clean, style: cleanStyle(input.style) };
}

function cleanColumn(input: unknown): Column | null {
  if (!isObject(input)) return null;
  const width = isObject(input.width) ? input.width : {};
  return {
    id: cleanId(input.id),
    width: {
      desktop: clamp(width.desktop, 1, 12, 12),
      tablet: clamp(width.tablet, 1, 12, 12),
      mobile: clamp(width.mobile, 1, 12, 12),
    },
    align: ["start", "center", "end"].includes(String(input.align))
      ? (input.align as Column["align"])
      : "start",
    style: cleanStyle(input.style),
    blocks: (Array.isArray(input.blocks) ? input.blocks : [])
      .slice(0, LIMITS.blocksPerColumn)
      .map(cleanBlock)
      .filter((block): block is Block => block !== null),
  };
}

function cleanThemeSection(input: Record<string, unknown>, theme: LoadedTheme | null): Section | null {
  const data = isObject(input.theme) ? input.theme : null;
  if (!data || typeof data.type !== "string") return null;
  const entry = (theme ?? loadTheme())?.sections.get(data.type);
  // A section from a theme that is no longer installed is dropped rather than saved broken.
  if (!entry) return null;
  return {
    id: cleanId(input.id),
    layout: "full",
    backgroundImage: "",
    overlay: 0,
    gap: 0,
    verticalAlign: "start",
    minHeight: 0,
    style: cleanStyle(undefined),
    columns: [],
    theme: {
      type: entry.def.type,
      props: cleanThemeProps(entry.def.fields, isObject(data.props) ? data.props : {}),
    },
  };
}

/** The shared-section marker, when it is a valid one. */
function cleanShared(input: unknown): Section["shared"] {
  if (!isObject(input) || typeof input.id !== "string" || !/^[0-9a-f]{24}$/.test(input.id)) return undefined;
  return { id: input.id, name: plainText(String(input.name ?? "")).slice(0, 100) || "Shared section" };
}

function cleanSection(input: unknown, theme?: LoadedTheme | null): Section | null {
  const section = cleanOneSection(input, theme);
  if (!section || !isObject(input)) return section;
  const shared = cleanShared(input.shared);
  return shared ? { ...section, shared } : section;
}

/** Cleans one section as sent by the editor (also used for shared sections). */
export function cleanOneSection(input: unknown, theme?: LoadedTheme | null): Section | null {
  if (!isObject(input)) return null;
  if (input.theme) return cleanThemeSection(input, theme ?? null);
  const columns = (Array.isArray(input.columns) ? input.columns : [])
    .slice(0, LIMITS.columns)
    .map(cleanColumn)
    .filter((column): column is Column => column !== null);
  if (columns.length === 0) return null;
  return {
    id: cleanId(input.id),
    layout: input.layout === "full" ? "full" : "boxed",
    backgroundImage: safeImage(input.backgroundImage),
    overlay: clamp(input.overlay, 0, 80, 0),
    gap: clamp(input.gap, 0, 5, 1.5),
    verticalAlign: ["start", "center", "end", "stretch"].includes(String(input.verticalAlign))
      ? (input.verticalAlign as Section["verticalAlign"])
      : "start",
    minHeight: clamp(input.minHeight, 0, 1200, 0),
    style: cleanStyle(input.style),
    columns,
  };
}

/**
 * Turns whatever the browser sent into a valid layout: unknown blocks and props are dropped,
 * numbers are kept in range, colours, links and images are checked and rich text is cleaned.
 */
export function cleanLayout(input: unknown, theme?: LoadedTheme | null): Section[] {
  if (!Array.isArray(input)) return [];
  const active = theme === undefined ? loadTheme() : theme;
  return input
    .slice(0, LIMITS.sections)
    .map((section) => cleanSection(section, active))
    .filter((section): section is Section => section !== null);
}

/** Plain text of a layout, for search snippets and the SEO word count. */
export function layoutText(sections: Section[]): string {
  const parts: string[] = [];
  const push = (value: unknown) => {
    if (typeof value === "string" && !/^(\/media\/|https?:|#|\/)/.test(value))
      parts.push(value.replace(/<[^>]*>/g, " "));
  };
  for (const section of sections) {
    if (section.theme) {
      for (const value of Object.values(section.theme.props ?? {})) {
        if (Array.isArray(value))
          value.forEach((row) => typeof row === "object" && Object.values(row).forEach(push));
        else push(value);
      }
      continue;
    }
    for (const column of section.columns) {
      for (const block of column.blocks) {
        for (const value of Object.values(block.props)) {
          if (typeof value === "string" && !/^(\/media\/|https?:|#|\/)/.test(value))
            parts.push(value.replace(/<[^>]*>/g, " "));
        }
      }
    }
  }
  return parts.join(" ").replace(/\s+/g, " ").trim();
}
