import type { ListItem, PropValue } from "@/lib/builder/types";

/**
 * Sets one value in a section's props by path: "title", or "items.2.title" for a list row.
 * Returns a changed copy; nothing is edited in place.
 */
export function setThemeProp(
  props: Record<string, PropValue> | undefined | null,
  path: string,
  value: string | boolean,
): Record<string, PropValue> {
  const safe = props ?? {};
  const [list, index, name] = path.split(".");
  if (index === undefined) return { ...safe, [path]: value };
  const rows = Array.isArray(safe[list]) ? ([...(safe[list] as unknown[])] as ListItem[]) : [];
  const at = Number(index);
  if (!rows[at] || typeof rows[at] !== "object" || !name) return safe;
  rows[at] = { ...rows[at], [name]: value };
  return { ...safe, [list]: rows };
}
