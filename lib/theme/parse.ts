import "server-only";
import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";
import { labelFor, type ThemeField, type ThemeSectionDef } from "./types";

type Doc = cheerio.CheerioAPI;

const EDIT_ATTRS: Array<[string, ThemeField["kind"]]> = [
  ["data-edit", "text"],
  ["data-edit-rich", "rich"],
  ["data-edit-img", "image"],
  ["data-edit-bg", "bg"],
  ["data-edit-link", "link"],
  ["data-edit-class", "class"],
  ["data-optional", "optional"],
];

const FIELD_NAME = /^[a-zA-Z][\w-]{0,40}$/;

/** Replaces <x data-partial="name"> with the partial's HTML, up to five levels deep. */
export function expandPartials(
  $: Doc,
  partials: Map<string, string>,
  depth = 0,
  chain: string[] = [],
): string[] {
  const missing: string[] = [];
  $("[data-partial]").each((_, element) => {
    const name = String($(element).attr("data-partial") ?? "");
    const html = partials.get(name);
    if (html === undefined) {
      missing.push(name);
      $(element).remove();
      return;
    }
    if (chain.includes(name) || depth >= 5) {
      missing.push(`${name} (loop or nested too deep)`);
      $(element).remove();
      return;
    }
    const inner = cheerio.load(html, null, false);
    missing.push(...expandPartials(inner, partials, depth + 1, [...chain, name]));
    $(element).replaceWith(inner.html() ?? "");
  });
  return missing;
}

function textOf($: Doc, element: Element): string {
  return $(element).text().replace(/\s+/g, " ").trim();
}

function bgOf($: Doc, element: Element): string {
  const style = String($(element).attr("style") ?? "");
  return (
    /url\(\s*['"]?([^'")]+)['"]?\s*\)/i.exec(style)?.[1] ??
    String($(element).attr("data-bg") ?? $(element).attr("data-bg-src") ?? "")
  );
}

/** The current value of one editable element, used as the field's default. */
function valueOf(
  $: Doc,
  element: Element,
  kind: ThemeField["kind"],
): { value: string | boolean; href?: string } {
  switch (kind) {
    case "rich":
      return { value: ($(element).html() ?? "").trim() };
    case "image":
      return { value: String($(element).attr("src") ?? "") };
    case "bg":
      return { value: bgOf($, element) };
    case "link":
      return { value: textOf($, element), href: String($(element).attr("href") ?? "#") };
    case "class":
      return { value: String($(element).attr("class") ?? "") };
    case "optional":
      return { value: true };
    default:
      return { value: textOf($, element) };
  }
}

/** True when `element` sits inside a repeat (or source) list below `root`. */
function insideList($: Doc, element: AnyNode, root: AnyNode): boolean {
  let node = element.parent;
  while (node && node !== root) {
    if (
      (node as Element).attribs &&
      ((node as Element).attribs["data-repeat"] !== undefined ||
        (node as Element).attribs["data-source"] !== undefined ||
        (node as Element).attribs["data-menu"] !== undefined)
    )
      return true;
    node = node.parent;
  }
  return false;
}

/** The editable fields directly under `root` (not those inside nested lists). */
function collectFields($: Doc, root: AnyNode, allowLists: boolean): ThemeField[] {
  const fields: ThemeField[] = [];
  const seen = new Set<string>();
  const add = (field: ThemeField) => {
    if (seen.has(field.name)) return;
    seen.add(field.name);
    fields.push(field);
  };

  $(root)
    .find("*")
    .each((_, element) => {
      if (insideList($, element, root)) return;
      const attribs = element.attribs;
      for (const [attr, kind] of EDIT_ATTRS) {
        const name = attribs[attr];
        if (name === undefined) continue;
        if (!FIELD_NAME.test(name)) throw new Error(`${attr}="${name}" is not a valid field name`);
        const { value, href } = valueOf($, element, kind);
        add({
          name,
          kind,
          label: attribs["data-label"] ?? labelFor(name),
          defaultValue: value,
          ...(href !== undefined ? { hrefDefault: href } : {}),
        });
      }
      const source = attribs["data-source"];
      if (source !== undefined && /^slider(:|$)/.test(source)) {
        // A slider list gets a field for choosing which admin slider fills it.
        const name = attribs["data-name"] ?? "slider";
        if (!FIELD_NAME.test(name))
          throw new Error(`data-name="${name}" is not a valid field name`);
        add({
          name,
          kind: "slider",
          label: attribs["data-label"] ?? "Slider",
          defaultValue: source.split(":")[1] ?? "",
        });
      }
      if (source !== undefined && /^form(:|$)/.test(source)) {
        // A form slot gets a field for choosing which Form Builder form fills it.
        const name = attribs["data-name"] ?? "form";
        if (!FIELD_NAME.test(name))
          throw new Error(`data-name="${name}" is not a valid field name`);
        add({
          name,
          kind: "form",
          label: attribs["data-label"] ?? "Form",
          defaultValue: source.split(":")[1] ?? "",
        });
      }
      const repeat = attribs["data-repeat"];
      if (repeat !== undefined) {
        if (!allowLists)
          throw new Error(`data-repeat="${repeat}" inside another list is not supported`);
        if (!FIELD_NAME.test(repeat))
          throw new Error(`data-repeat="${repeat}" is not a valid field name`);
        const items = $(element).children().toArray();
        if (items.length === 0)
          throw new Error(
            `data-repeat="${repeat}" needs at least one child element to use as the item design`,
          );
        const sub = collectFields($, items[0], false);
        const defaults = items.map((item) => {
          const row: Record<string, string | boolean> = {};
          for (const field of sub) {
            const attr = EDIT_ATTRS.find(([, kind]) => kind === field.kind)![0];
            const target = $(item).is(`[${attr}="${field.name}"]`)
              ? item
              : $(item).find(`[${attr}="${field.name}"]`).get(0);
            if (!target) {
              row[field.name] = field.defaultValue as string | boolean;
              continue;
            }
            const { value, href } = valueOf($, target, field.kind);
            row[field.name] = value;
            if (href !== undefined) row[`${field.name}__href`] = href;
          }
          return row;
        });
        add({
          name: repeat,
          kind: "list",
          label: attribs["data-label"] ?? labelFor(repeat),
          defaultValue: defaults,
          fields: sub,
        });
      }
    });
  return fields;
}

/** Reads a section file: its name, icon and editable fields. */
export function parseSection(
  base: string,
  html: string,
  partials: Map<string, string>,
): ThemeSectionDef {
  const $ = cheerio.load(html, null, false);
  const missing = expandPartials($, partials);
  if (missing.length > 0) throw new Error(`partial not found: ${missing.join(", ")}`);
  const root = $("[data-section]").first();
  if (root.length === 0) throw new Error('needs one element with data-section="Name"');
  const element = root.get(0)!;
  return {
    type: `theme:${base}`,
    file: `${base}.html`,
    name: String(root.attr("data-section") || labelFor(base)),
    icon: /^[a-z0-9-]+$/.test(String(root.attr("data-icon") ?? ""))
      ? String(root.attr("data-icon"))
      : "palette",
    category: String(root.attr("data-category") ?? "Theme"),
    fields: [...valueFieldsOfRoot($, element), ...collectFields($, element, true)],
  };
}

/** Editable attributes on the section element itself (for example a background). */
function valueFieldsOfRoot($: Doc, element: Element): ThemeField[] {
  const fields: ThemeField[] = [];
  for (const [attr, kind] of EDIT_ATTRS) {
    const name = element.attribs[attr];
    if (name === undefined || !FIELD_NAME.test(name)) continue;
    const { value, href } = valueOf($, element, kind);
    fields.push({
      name,
      kind,
      label: element.attribs["data-label"] ?? labelFor(name),
      defaultValue: value,
      ...(href !== undefined ? { hrefDefault: href } : {}),
    });
  }
  return fields;
}

/** Fields of the layout's partials (header, footer, ...) that the client can edit once for the whole site. */
export function globalFields(layout: string, partials: Map<string, string>): ThemeField[] {
  const $ = cheerio.load(layout, null, false);
  expandPartials($, partials);
  const root = $.root().get(0)!;
  return collectFields($, root, true);
}
