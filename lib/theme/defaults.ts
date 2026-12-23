import type { ListItem, PropValue } from "@/lib/builder/types";
import { hrefKey, type ThemeField } from "./types";

/** The theme's own starting values for a set of fields (usable in the browser). */
export function defaultThemeProps(fields: ThemeField[]): Record<string, PropValue> {
  const props: Record<string, PropValue> = {};
  for (const field of fields) {
    if (field.kind === "list") {
      props[field.name] = (Array.isArray(field.defaultValue) ? field.defaultValue : []).map(
        (row) => ({ ...(row as ListItem) }),
      );
      continue;
    }
    props[field.name] = field.defaultValue as string | boolean;
    if (field.kind === "link") props[hrefKey(field.name)] = field.hrefDefault ?? "#";
  }
  return props;
}
