import { MAX_MENU_DEPTH } from "@/lib/cms/menu-locations";
import { toSlug } from "@/lib/cms/slug";
import { plainText } from "@/lib/security/sanitize";
import type { MenuItem } from "@/models/Navigation";

const MAX_ITEMS = 300;
const TYPES = ["page", "category", "custom"];

/** Menu links may point inside the site or to a normal web address; nothing else. */
function safeLink(link: unknown): string {
  const value = typeof link === "string" ? link.trim().slice(0, 500) : "";
  return /^(\/|#|https?:\/\/|mailto:|tel:)/i.test(value) ? value : "";
}

/**
 * Rebuilds the menu tree from what the browser sent, keeping only known fields.
 * Returns an error message when something is wrong.
 */
function cleanTree(input: unknown, depth: number, counter: { n: number }): MenuItem[] | string {
  if (!Array.isArray(input)) return "The menu could not be read.";
  if (depth > MAX_MENU_DEPTH) return `Menus can be at most ${MAX_MENU_DEPTH} levels deep.`;

  const out: MenuItem[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") return "The menu could not be read.";
    const item = raw as Record<string, unknown>;
    if (++counter.n > MAX_ITEMS) return `A menu can have at most ${MAX_ITEMS} items.`;

    const text = plainText(String(item.text ?? "")).slice(0, 150);
    const type = String(item.type ?? "");
    const link = safeLink(item.link);
    if (!text) return "Every menu item needs a title.";
    if (!TYPES.includes(type)) return "The menu contains an unknown kind of item.";
    if (!link) return `"${text}" needs a link that starts with / or http.`;

    const id = String(item.id ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 60) || `custom-${counter.n}`;
    const slug = toSlug(String(item.slug ?? "")) || toSlug(text) || id.toLowerCase();
    const children = cleanTree(item.children ?? [], depth + 1, counter);
    if (typeof children === "string") return children;

    out.push({
      id,
      text,
      slug,
      type: type as MenuItem["type"],
      key: slug,
      link,
      // Icon is a list of CSS class names, e.g. "bi bi-house".
      icon: String(item.icon ?? "").replace(/[^A-Za-z0-9 _-]/g, "").trim().slice(0, 80),
      children,
    });
  }
  return out;
}

/** The menu tree with only known fields and safe links, or an error message. */
export function cleanMenuTree(input: unknown): MenuItem[] | string {
  return cleanTree(input, 1, { n: 0 });
}
