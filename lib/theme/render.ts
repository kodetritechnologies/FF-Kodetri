import "server-only";
import { createHash } from "node:crypto";
import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";
import type { PropValue } from "@/lib/builder/types";
import {
  getFaq,
  getMenu,
  getSlider,
  listPublicBlogs,
  menuHref,
  type MenuItem,
} from "@/lib/site/content";
import { siteCached } from "@/lib/site/site-cache";
import { themeModuleRows } from "@/lib/modules/site";
import { getWebsitePlansCacheEpoch, listWebsitePlans } from "@/lib/platform/plans";
import { getFooterSections, getSocialLinks } from "@/lib/site-settings";
import { getWebsiteSettings } from "@/lib/website-settings";
import { assetVersion, type LoadedTheme } from "./loader";
import { expandPartials } from "./parse";
import { hrefKey, type ThemeField } from "./types";
import { themeFileUrl, themeUrl } from "./url";
import { cleanThemeProps } from "./values";
import { isResizable, SIZES, sizesForWidth, srcSetFor } from "@/lib/media/responsive";
import { getSite } from "@/lib/site";
import { currencySymbolMap, getDefaultCurrency, listCurrencies } from "@/lib/currency";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/files";
import { type FormField, type FormRow } from "@/lib/forms/fields";
import { resolveFormRows } from "@/lib/forms/resolve";
import { Blog } from "@/models/Blog";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { File as FileModel } from "@/models/File";
import { Form } from "@/models/Form";
import { Product } from "@/models/Product";

type Doc = cheerio.CheerioAPI;
type Selection = cheerio.Cheerio<AnyNode>;

export interface RenderOptions {
  now: Date;
  /** Path of the page being shown, for marking the current menu link. */
  path?: string;
  /** Adds data-vb-* markers so the visual editor can edit text in place. */
  editing?: boolean;
}

const ATTR_OF: Record<Exclude<ThemeField["kind"], "list">, string> = {
  text: "data-edit",
  rich: "data-edit-rich",
  image: "data-edit-img",
  bg: "data-edit-bg",
  link: "data-edit-link",
  class: "data-edit-class",
  optional: "data-optional",
  slider: "data-source",
  form: "data-source",
};

const LIST_ATTRS = ["data-repeat", "data-source", "data-menu"];

/** Theme markers removed from the finished HTML. */
const THEME_ATTRS = [
  "data-section",
  "data-icon",
  "data-category",
  "data-label",
  "data-partial",
  "data-content",
  "data-field",
  "data-active-class",
  "data-first-class",
  "data-first-unhide",
  "data-first-selected",
  "data-first-hide-other",
  "data-static-item",
  "data-tint",
  "data-optional-field",
  "data-lines",
  "data-href-fallback",
  "data-filter",
  "data-sort",
  "data-name",
  "data-href-field",
  "data-alt-field",
  "data-slider-slug",
  "data-form-slug",
  "data-submit-class",
  "data-site-logo",
  "data-submenu",
  ...LIST_ATTRS,
  ...Object.values(ATTR_OF),
];

// ── Addresses ──────────────────────────────────────────────────────────────

function rewriteStyleUrls(style: string): string {
  return style.replace(
    /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,
    (_, quote: string, url: string) => `url(${quote}${themeUrl(url)}${quote})`,
  );
}

/** Uploaded photos in theme markup get srcset (phones download smaller copies) and load lazily. */
function responsiveImages($: Doc) {
  $("img[src]").each((_, element) => {
    const attrs = element.attribs;
    const set = attrs.srcset ? undefined : srcSetFor(attrs.src);
    const fit = sizesForWidth(attrs.width, SIZES.full);
    if (set && fit !== null) {
      attrs.srcset = set;
      attrs.sizes ??= fit;
    }
    if (isResizable(attrs.src)) {
      attrs.loading ??= "lazy";
      attrs.decoding ??= "async";
    }
  });
}

const URL_ATTRS = [
  "src",
  "href",
  "poster",
  "data-src",
  "data-bg",
  "data-bg-src",
  "data-background",
  "data-mask-src",
  "action",
] as const;

const URL_SELECTOR = URL_ATTRS.map((attr) => `[${attr}]`).join(",");
const BG_ATTRS = ["data-bg", "data-background", "data-bg-src"] as const;

function rewriteUrls($: Doc) {
  $(URL_SELECTOR).each((_, node) => {
    const element = node as Element;
    for (const attr of URL_ATTRS) {
      const value = element.attribs[attr];
      if (value !== undefined) element.attribs[attr] = themeUrl(value);
    }
  });
  $("[srcset],[data-srcset]").each((_, element) => {
    for (const attr of ["srcset", "data-srcset"]) {
      const value = element.attribs[attr];
      if (value === undefined) continue;
      element.attribs[attr] = value
        .split(",")
        .map((part) => {
          const [url, ...size] = part.trim().split(/\s+/);
          return [themeUrl(url), ...size].join(" ");
        })
        .join(", ");
    }
  });
  $("[style]").each((_, element) => {
    if (element.attribs.style.includes("url("))
      element.attribs.style = rewriteStyleUrls(element.attribs.style);
  });
  $("style").each((_, element) => {
    $(element).text(rewriteStyleUrls($(element).text()));
  });
}

function stripMarkers($: Doc) {
  const selector = THEME_ATTRS.map((attr) => `[${attr}]`).join(",");
  $(selector).each((_, node) => {
    const element = node as Element;
    for (const attr of THEME_ATTRS) delete element.attribs[attr];
  });
  $("*").each((_, node) => {
    const element = node as Element;
    for (const key of Object.keys(element.attribs ?? {})) {
      if (key.startsWith("data-attr-")) delete element.attribs[key];
    }
  });
}

// ── Fields ─────────────────────────────────────────────────────────────────

/** True when `element` is inside a list (repeat, source or menu) that lies below `root`. */
function insideList(element: AnyNode, root: AnyNode): boolean {
  let node = element.parent;
  while (node && node !== root) {
    const attribs = (node as Element).attribs;
    if (attribs && LIST_ATTRS.some((attr) => attribs[attr] !== undefined)) return true;
    node = node.parent;
  }
  return false;
}

/** Elements under `root` (or `root` itself) carrying `attr="name"`, leaving out nested lists. */
function targets($: Doc, root: Element, attr: string, name: string): Element[] {
  const self = root.attribs?.[attr] === name ? [root] : [];
  const found = $(root)
    .find(`[${attr}="${name}"]`)
    .toArray()
    .filter((element) => !insideList(element, root));
  return [...self, ...found];
}

/** Replaces the longest non-empty text node in `nodes`, preserving surrounding whitespace. */
function replaceLongestText(nodes: AnyNode[], value: string) {
  const main = nodes.reduce((best, child) =>
    (child as unknown as { data: string }).data.length >
    (best as unknown as { data: string }).data.length
      ? child
      : best,
  );
  const data = (main as unknown as { data: string }).data;
  (main as unknown as { data: string }).data =
    `${/^\s/.test(data) ? " " : ""}${value}${/\s$/.test(data) ? " " : ""}`;
}

/** Collects non-empty text nodes inside `nodes`, skipping svg/style/script subtrees. */
function collectNestedTextNodes(nodes: AnyNode[], out: AnyNode[] = []): AnyNode[] {
  for (const node of nodes) {
    if (node.type === "text") {
      if ((node as unknown as { data: string }).data.trim() !== "") out.push(node);
    } else if (
      node.type === "tag" &&
      !["svg", "style", "script"].includes((node as Element).tagName)
    ) {
      collectNestedTextNodes((node as Element).children ?? [], out);
    }
  }
  return out;
}

/** Replaces an element's text but keeps icons and other child elements next to it. */
function setText($: Doc, element: Element, value: string) {
  const children = $(element).contents().toArray();
  if (!children.some((child) => child.type === "tag")) {
    $(element).text(value);
    return;
  }
  const texts = children.filter(
    (child) => child.type === "text" && (child as unknown as { data: string }).data.trim() !== "",
  );
  if (texts.length > 0) {
    replaceLongestText(texts, value);
    return;
  }
  const nested = collectNestedTextNodes(children);
  if (nested.length > 0) {
    replaceLongestText(nested, value);
    return;
  }
  if (value.trim() !== "") {
    $(element).append($("<span></span>").text(` ${value}`).html() ?? "");
  }
}

function setBackground(element: Element, url: string) {
  const style = element.attribs.style ?? "";
  if (!url) {
    element.attribs.style = style
      .replace(/background-image\s*:[^;]*;?/i, "")
      .replace(/url\([^)]*\)/i, "none");
    for (const attr of BG_ATTRS) {
      if (element.attribs[attr] !== undefined) element.attribs[attr] = "";
    }
    return;
  }
  const value = `url("${url.replace(/["\\]/g, "")}")`;
  if (/url\([^)]*\)/i.test(style)) element.attribs.style = style.replace(/url\([^)]*\)/i, value);
  else
    element.attribs.style = `${style}${style && !style.trim().endsWith(";") ? ";" : ""}background-image:${value};`;
  for (const attr of BG_ATTRS) {
    if (element.attribs[attr] !== undefined) element.attribs[attr] = url;
  }
}

function applyFields(
  $: Doc,
  root: Element,
  fields: ThemeField[],
  values: Record<string, PropValue>,
  options: RenderOptions,
  prefix = "",
) {
  for (const field of fields) {
    if (field.kind === "list") {
      applyList($, root, field, values[field.name], options, prefix);
      continue;
    }
    const value = values[field.name];
    if (field.kind === "slider" || field.kind === "form") {
      const targetAttr = field.kind === "slider" ? "data-slider-slug" : "data-form-slug";
      const prefixAttr = field.kind === "slider" ? "slider" : "form";
      $(root)
        .find(`[data-source^="${prefixAttr}"]`)
        .addBack(`[data-source^="${prefixAttr}"]`)
        .each((_, node) => {
          const element = node as Element;
          if ((element.attribs["data-name"] ?? prefixAttr) === field.name)
            element.attribs[targetAttr] = String(value ?? "");
        });
      continue;
    }
    for (const element of targets($, root, ATTR_OF[field.kind], field.name)) {
      const key = `${prefix}${field.name}`;
      switch (field.kind) {
        case "text":
          setText($, element, String(value ?? ""));
          if (options.editing) element.attribs["data-vb-edit"] = key;
          break;
        case "rich":
          $(element).html(String(value ?? ""));
          if (options.editing) element.attribs["data-vb-rich"] = key;
          break;
        case "image":
          if (!value) {
            $(element).remove();
            break;
          }
          element.attribs.src = String(value);
          delete element.attribs.srcset;
          if (options.editing) element.attribs["data-vb-field"] = key;
          break;
        case "bg":
          // Backgrounds are changed in the Properties panel: a click on the canvas selects the section.
          setBackground(element, String(value ?? ""));
          break;
        case "link":
          setText($, element, String(value ?? ""));
          element.attribs.href = String(values[hrefKey(field.name)] ?? "#") || "#";
          if (options.editing) element.attribs["data-vb-edit"] = key;
          break;
        case "class":
          element.attribs.class = String(value ?? "");
          break;
        case "optional":
          if (value === false) $(element).remove();
          break;
      }
    }
  }
}

function applyList(
  $: Doc,
  root: Element,
  field: ThemeField,
  value: PropValue | undefined,
  options: RenderOptions,
  prefix: string,
) {
  const rows = Array.isArray(value)
    ? value.filter(
        (row): row is Record<string, string | boolean> => typeof row === "object" && row !== null,
      )
    : [];
  for (const container of targets($, root, "data-repeat", field.name)) {
    const template = $(container).children().first().clone();
    $(container).empty();
    rows.forEach((row, index) => {
      const item = template.clone();
      const element = item.get(0) as Element | undefined;
      if (!element) return;
      applyFields($, element, field.fields ?? [], row, options, `${prefix}${field.name}.${index}.`);
      if (options.editing) element.attribs["data-vb-item"] = `${prefix}${field.name}.${index}`;
      $(container).append(item);
    });
  }
}

// ── Website data: menus, blog posts, FAQ ───────────────────────────────────

function fillMenu($: Doc, list: Selection, items: MenuItem[], depth = 0) {
  const children = list.children().toArray();
  const hasSub = (li: AnyNode) =>
    $(li).children("ul,ol,[data-submenu]").length > 0 || $(li).find("[data-submenu]").length > 0;
  const plain = children.find((li) => !hasSub(li)) ?? children[0];
  const parent = children.find((li) => hasSub(li)) ?? plain;
  if (!plain) return;
  const templates = { plain: $(plain).clone(), parent: $(parent).clone() };
  list.empty();
  items.forEach((item, index) => {
    const withChildren = depth < 3 && Array.isArray(item.children) && item.children.length > 0;
    const li = (withChildren ? templates.parent : templates.plain).clone();
    const style = li.attr("style");
    if (style && /--item-index\s*:/i.test(style)) {
      li.attr("style", style.replace(/(--item-index\s*:)\s*\d+/i, `$1${index}`));
    }
    const link = li.is("a") ? li : li.find("a").first();
    if (link.length > 0) {
      setText($, link.get(0) as Element, item.text);
      link.attr("href", menuHref(item));
    }
    const sub =
      li.find("[data-submenu]").first().length > 0
        ? li.find("[data-submenu]").first()
        : li.children("ul,ol").first();
    if (sub.length > 0) {
      if (withChildren) fillMenu($, sub, item.children, depth + 1);
      else sub.remove();
    }
    list.append(li);
  });
}

const normalPath = (value: string) => value.split(/[?#]/)[0].replace(/\/+$/, "") || "/";

/** Menus marked data-active-class="x" get class x on the current page's link and its list item. */
function markActive($: Doc, path: string) {
  const here = normalPath(path);
  $("[data-active-class]").each((_, node) => {
    const menu = node as Element;
    const name = String(menu.attribs["data-active-class"]).replace(/[^\w-]/g, "");
    if (!name) return;
    $(menu)
      .find("a[href]")
      .each((__, link) => {
        if (normalPath(String((link as Element).attribs.href)) !== here) return;
        $(link).addClass(name);
        const item = $(link).parent("li");
        if (item.length > 0) item.addClass(name);
      });
    delete menu.attribs["data-active-class"];
  });
}

const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

function fillItems($: Doc, container: Selection, rows: Array<Record<string, string>>) {
  const existingChildren = container.children().toArray();
  const staticTail = existingChildren
    .filter((child) => (child as Element).attribs?.["data-static-item"] !== undefined)
    .map((child) => $(child).clone());
  const nonStaticChildren = existingChildren.filter(
    (child) => (child as Element).attribs?.["data-static-item"] === undefined,
  );
  const fallbackImages = nonStaticChildren.map(
    (child) => $(child).find('img[data-field="image"]').first().attr("src") ?? "",
  );
  const containerEl = container.get(0) as Element | undefined;
  if (containerEl?.attribs?.style && /--card-count\s*:/i.test(containerEl.attribs.style)) {
    containerEl.attribs.style = containerEl.attribs.style.replace(
      /(--card-count\s*:)\s*\d+/i,
      `$1${rows.length}`,
    );
  }
  const template = $(nonStaticChildren[0] ?? existingChildren[0]).clone();
  // data-first-class="active" on the item design: the first item gets that class (carousels need it).
  const firstClass = String(template.attr("data-first-class") ?? "").replace(/[^\w\s-]/g, "");
  const firstUnhide = template.attr("data-first-unhide") !== undefined;
  const firstSelected = template.attr("data-first-selected") !== undefined;
  template.removeAttr("data-first-class").removeAttr("data-first-unhide").removeAttr("data-first-selected");
  container.empty();
  rows.forEach((row, position) => {
    const item = template.clone();
    const rootEl = item.get(0) as Element | undefined;
    if (position === 0 && firstClass) item.addClass(firstClass);
    if (firstUnhide) {
      if (position === 0) item.removeAttr("hidden");
      else item.attr("hidden", "");
    }
    if (firstSelected) {
      item.attr("aria-selected", position === 0 ? "true" : "false");
      if (position === 0) item.removeAttr("tabindex");
      else item.attr("tabindex", "-1");
    }
    if (rootEl?.attribs?.style && /--card-index\s*:/i.test(rootEl.attribs.style)) {
      rootEl.attribs.style = rootEl.attribs.style.replace(
        /(--card-index\s*:)\s*-?\d+/i,
        `$1${position}`,
      );
    }
    item
      .find("[data-tint]")
      .addBack("[data-tint]")
      .each((_, node) => {
        const el = node as Element;
        const start = row.tint_start?.trim();
        const end = row.tint_end?.trim();
        if (start && end) {
          let cur = el.attribs.style ?? "";
          cur = cur
            .replace(/--tint-start\s*:[^;]*;?/i, "")
            .replace(/--tint-end\s*:[^;]*;?/i, "");
          const sep = cur && !cur.trim().endsWith(";") ? ";" : "";
          el.attribs.style = `${cur}${sep}--tint-start:${start};--tint-end:${end}`;
        }
      });
    item
      .find("[data-optional-field]")
      .addBack("[data-optional-field]")
      .each((_, node) => {
        const el = node as Element;
        const key = String(el.attribs["data-optional-field"]);
        if (!(row[key] ?? "").trim()) $(el).remove();
      });
    item
      .find("[data-field]")
      .addBack("[data-field]")
      .each((_, node) => {
        const element = node as Element;
        const name = String(element.attribs["data-field"]);
        const value = row[name] ?? "";
        if (name === "url") element.attribs.href = value || "#";
        else if (name === "link") {
          const fallback = element.attribs["data-href-fallback"] ?? "";
          // A slide without a link has no button; a linked card with fallback keeps its wrapper.
          if (value || fallback) element.attribs.href = value || fallback;
          else $(element).remove();
        } else if (name === "image" || element.tagName === "img") {
          if (element.tagName === "img") {
            const fallback =
              name === "image" && fallbackImages.length > 0
                ? fallbackImages[position % fallbackImages.length]
                : "";
            const resolved = value ? themeUrl(value) : "";
            const finalSrc = resolved || fallback || element.attribs.src || "";
            if (!finalSrc) {
              $(element).remove();
              return;
            }
            element.attribs.src = finalSrc;
            if (row.alt !== undefined || row.title !== undefined)
              element.attribs.alt = row.alt ?? row.title ?? "";
            delete element.attribs.srcset;
          } else if (value) {
            setBackground(element, themeUrl(value));
            if (name === "image" && row.image_style?.trim()) {
              appendStyle(element, row.image_style.trim());
            }
          }
        } else if (name === "index") {
          // Carousel indicators: the slide number they jump to.
          for (const attr of ["data-bs-slide-to", "data-slide-to"])
            if (element.attribs[attr] !== undefined) element.attribs[attr] = value;
          if (element.attribs["aria-label"] !== undefined)
            element.attribs["aria-label"] = `Slide ${Number(value) + 1}`;
        } else if (name === "answer" || name === "content") $(element).html(value);
        else if (element.attribs["data-lines"] === "li") {
          const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
          if (lines.length === 0) $(element).remove();
          else $(element).html(lines.map((line) => `<li>${escHtml(line)}</li>`).join(""));
        } else setText($, element, value);
        // A link that is also the title or image wrapper gets the post's address too.
        if (element.tagName === "a" && name !== "url" && name !== "link" && (row.url || row.link))
          element.attribs.href = row.url || row.link;
      });
    item
      .find("[data-href-field]")
      .addBack("[data-href-field]")
      .each((_, node) => {
        const element = node as Element;
        const fieldName = String(element.attribs["data-href-field"]);
        const fallback = element.attribs["data-href-fallback"] ?? "";
        const href = (row[fieldName] ?? "").trim() || fallback;
        if (element.tagName === "a") {
          if (href) element.attribs.href = href;
          else $(element).remove();
        }
      });
    item
      .find("[data-alt-field]")
      .addBack("[data-alt-field]")
      .each((_, node) => {
        const element = node as Element;
        const fieldName = String(element.attribs["data-alt-field"]);
        if (row[fieldName] !== undefined) element.attribs.alt = row[fieldName];
      });
    item
      .find("*")
      .addBack()
      .each((_, node) => {
        const element = node as Element;
        for (const key of Object.keys(element.attribs ?? {})) {
          if (!key.startsWith("data-attr-")) continue;
          const attrName = key.slice("data-attr-".length);
          const fieldName = element.attribs[key];
          if (attrName && fieldName) element.attribs[attrName] = row[fieldName] ?? "";
          delete element.attribs[key];
        }
      });
    container.append(item);
  });
  for (const extra of staticTail) {
    extra.removeAttr("data-static-item");
    container.append(extra);
  }
}

const escHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function renderFormFieldPreview(
  field: FormField,
  hideLabels: boolean,
  defaultCurrency: string,
  symbols: Record<string, string>,
  submitClass = "th-btn style3",
): string {
  if (field.type === "header") {
    const tag = /^h[1-6]$/.test(field.subtype ?? "") ? field.subtype : "h3";
    return `<${tag}>${escHtml(field.content ?? "")}</${tag}>`;
  }
  if (field.type === "paragraph") return `<p>${escHtml(field.content ?? "")}</p>`;
  if (field.type === "hidden" || field.type === "captcha") return "";
  if (field.type === "submit") {
    return `<div class="mb-3"><button type="button" class="${escHtml(submitClass)}">${escHtml(field.value || "Submit")}</button></div>`;
  }
  const sym = symbols[field.currency || defaultCurrency] ?? `${field.currency || defaultCurrency} `;
  const label = !hideLabels && field.type !== "total"
    ? `<label class="form-label">${escHtml(field.label)}${field.required ? ' <span class="text-danger">*</span>' : ""}</label>`
    : "";
  const placeholder = escHtml(field.placeholder || field.label || "");
  if (field.type === "textarea") {
    return `<div class="mb-3">${label}<textarea class="form-control" rows="${field.rows ?? 3}" placeholder="${placeholder}" disabled></textarea></div>`;
  }
  if (field.type === "select") {
    const opts = (field.options ?? [])
      .map((o) => `<option>${escHtml(o.label)}</option>`)
      .join("");
    return `<div class="mb-3">${label}<select class="form-select" disabled><option value="">${escHtml(field.placeholder || "Select an option")}</option>${opts}</select></div>`;
  }
  if (field.type === "radio" || field.type === "checkbox") {
    const items = (field.options ?? [])
      .map((o) => `<div class="form-check"><input class="form-check-input" type="${field.type}" disabled><label class="form-check-label">${escHtml(o.label)}</label></div>`)
      .join("");
    return `<div class="mb-3">${label}${items}</div>`;
  }
  if (field.type === "price") {
    return `<div class="mb-3">${label}<div class="input-group"><span class="input-group-text">${escHtml(sym)}</span><input class="form-control" type="number" placeholder="${placeholder}" disabled></div></div>`;
  }
  if (field.type === "total") {
    return `<div class="alert alert-info mb-3"><strong>${escHtml(field.label || "Total")}: ${escHtml(sym)}0.00</strong></div>`;
  }
  return `<div class="mb-3">${label}<input class="form-control" type="${escHtml(field.type)}" placeholder="${placeholder}" disabled></div>`;
}

function renderFormPreviewHtml(
  form: { form_class?: string; hide_label?: boolean },
  rows: FormRow[],
  defaultCurrency: string,
  symbols: Record<string, string>,
  submitClass = "th-btn style3",
): string {
  const cls = escHtml(`dynamic-form ${form.form_class ?? ""}`.trim());
  const hide = form.hide_label === true;
  const rowsHtml = rows
    .map(
      (row) =>
        `<div class="row">${row.columns
          .map(
            (col) =>
              `<div class="col-md-${col.width}">${col.fields
                .map((f) => renderFormFieldPreview(f, hide, defaultCurrency, symbols, submitClass))
                .join("")}</div>`,
          )
          .join("")}</div>`,
    )
    .join("");
  const hasSubmit = rows.some((r) => r.columns.some((c) => c.fields.some((f) => f.type === "submit")));
  const fallbackBtn = hasSubmit ? "" : `<button type="button" class="${escHtml(submitClass)}">Submit</button>`;
  return `<form class="${cls}">${rowsHtml}${fallbackBtn}</form>`;
}

async function applyData($: Doc, options: RenderOptions) {
  const menus = $("[data-menu]").toArray();
  for (const element of menus) {
    const items = await getMenu(String(element.attribs["data-menu"]));
    // Links come only from CMS → Navigation. The template's own links are just the design of one
    // item, so with no menu saved the list stays empty.
    if (items.length > 0) fillMenu($, $(element), items);
    else $(element).empty();
  }

  for (const element of $("[data-source]").toArray()) {
    const [source, arg = ""] = String(element.attribs["data-source"]).split(":");
    if (source === "blogs") {
      const count = Math.min(24, Math.max(1, Number(arg) || 3));
      const listing = await listPublicBlogs(options.now, { limit: count });
      if (listing.items.length === 0 && options.editing) continue;
      fillItems(
        $,
        $(element),
        listing.items.map((post) => ({
          title: post.name,
          excerpt: post.excerpt,
          image: post.image ?? "",
          url: `/blog/${post.slug}`,
          date: dateText(post.publishedAt),
          readTime: post.readTime,
        })),
      );
    } else if (source === "footer-sections") {
      const sections = await getFooterSections();
      if (sections.length === 0 && options.editing) continue;
      fillItems(
        $,
        $(element),
        sections.map((section) => ({ title: section.title, content: section.content })),
      );
    } else if (source === "social-links") {
      const links = await getSocialLinks();
      if (links.length === 0 && options.editing) continue;
      fillItems(
        $,
        $(element),
        links.map((item) => ({
          title: item.name,
          name: item.name,
          url: item.link,
          image: item.icon,
        })),
      );
    } else if (source === "slider") {
      const slug = String(element.attribs["data-slider-slug"] || arg || "");
      const slider = slug ? await getSlider(slug) : null;
      // In the editor, a section without a slider chosen keeps the template's own slides,
      // with the first one marked so the design still shows a slide.
      if (!slider && options.editing) {
        const first = $(element).children().first();
        const firstClass = String(first.attr("data-first-class") ?? "").replace(/[^\w\s-]/g, "");
        if (firstClass) first.addClass(firstClass);
        continue;
      }
      const slides = slider?.slides ?? [];
      fillItems(
        $,
        $(element),
        slides.map((slide, index) => ({
          image: slide.image,
          alt: slide.alt,
          heading: slide.heading,
          description: slide.description,
          link: slide.link,
          index: String(index),
          number: String(index + 1),
        })),
      );
    } else if (source === "brands") {
      await connectDb();
      const brands = await Brand.find({}).sort({ created_at: 1, name: 1 }).lean();
      if (brands.length === 0 && options.editing) continue;
      const imgIds = brands.map((b) => b.featured_image).filter(Boolean);
      const files = imgIds.length
        ? await FileModel.find({ _id: { $in: imgIds } }).select("path").lean()
        : [];
      const imgMap = new Map(files.map((f) => [String(f._id), mediaUrl(f.path)]));
      fillItems(
        $,
        $(element),
        brands.map((brand) => ({
          name: brand.name,
          title: brand.name,
          alt: brand.name,
          image: brand.featured_image ? (imgMap.get(String(brand.featured_image)) ?? "") : "",
          url: "#",
        })),
      );
    } else if (source === "module") {
      // data-source="module:projects:6": the latest records of a Module Builder module.
      const count = Number(String(element.attribs["data-source"]).split(":")[2]) || 3;
      const sortRaw = String(element.attribs["data-sort"] ?? "");
      const sort = sortRaw === "asc" || sortRaw === "desc" || sortRaw === "order" ? sortRaw : "desc";
      const filterAttr = String(element.attribs["data-filter"] ?? "");
      const eqIdx = filterAttr.indexOf("=");
      const filterField = eqIdx > 0 ? filterAttr.slice(0, eqIdx).trim() : undefined;
      const filterValue = eqIdx > 0 ? filterAttr.slice(eqIdx + 1).trim() : undefined;
      const rows = arg ? await themeModuleRows(arg.toLowerCase(), count, { sort, filterField, filterValue }) : null;
      if ((!rows || rows.length === 0) && options.editing) continue;
      if (element.tagName === "select") {
        const placeholder = $(element)
          .children("option")
          .toArray()
          .find((opt) => (opt as Element).attribs.disabled !== undefined || (opt as Element).attribs.value === "");
        $(element).empty();
        if (placeholder) $(element).append(placeholder);
        for (const row of rows ?? []) {
          const val = row.slug || row.title;
          $(element).append($("<option></option>").attr("value", val).text(row.title));
        }
        continue;
      }
      fillItems($, $(element), rows ?? []);
    } else if (source === "products") {
      // data-source="products:8", with data-category="mugs" and data-flag="featured" (store websites or seeded themes).
      const site = await getSite();
      if (site?.type !== "ecommerce" && !(await Product.exists({ deleted_at: null }))) {
        if (!options.editing) $(element).empty();
        continue;
      }
      const { listShop } = await import("@/lib/store/catalog");
      const flag = String(element.attribs["data-flag"] ?? "");
      const listing = await listShop(options.now, {
        limit: Math.min(24, Math.max(1, Number(arg) || 4)),
        category: String(element.attribs["data-category"] ?? "").toLowerCase().replace(/[^a-z0-9,-]/g, "") || undefined,
        flag: (["featured", "hot", "trending", "recommended"].includes(flag) ? flag : undefined) as "featured" | undefined,
      });
      if (listing.items.length === 0 && options.editing) continue;
      const symbol = site?.currency?.symbol || (await getDefaultCurrency()).symbol;
      const money = (value: number) => `${symbol}${value.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
      fillItems(
        $,
        $(element),
        listing.items.map((item) => {
          const extras: Record<string, string> = {};
          for (const [k, v] of Object.entries(item.customFields ?? {})) {
            extras[k] = Array.isArray(v) ? (v[0] ?? "") : String(v ?? "");
          }
          return {
            ...extras,
            title: item.name,
            short_description: item.shortDescription ?? "",
            url: `/product/${item.slug}`,
            image: item.image ?? "",
            alt: item.name,
            price: `${item.variable && item.priceMin !== item.priceMax ? "From " : ""}${money(item.priceMin)}`,
            mrp: item.onSale && !item.variable ? money(item.mrp) : "",
            brand: item.brand ?? "",
            badge: !item.inStock ? "Sold out" : item.onSale ? "Sale" : (item.badges[0] ?? ""),
          };
        }),
      );
    } else if (source === "faq") {
      const faq = arg ? await getFaq(arg) : null;
      if (!faq && options.editing) continue;
      fillItems(
        $,
        $(element),
        (faq?.items ?? []).map((item, index) => {
          const n = String(index + 1);
          const isFirst = index === 0;
          return {
            question: item.question,
            answer: item.answer,
            index: String(index),
            number: n,
            heading_id: `collapse-item-${n}`,
            collapse_id: `collapse-${n}`,
            collapse_target: `#collapse-${n}`,
            first_card_class: isFirst ? "accordion-card style2 active" : "accordion-card style2",
            first_btn_class: isFirst ? "accordion-button" : "accordion-button collapsed",
            first_panel_class: isFirst ? "accordion-collapse collapse show" : "accordion-collapse collapse",
            first_expanded: isFirst ? "true" : "false",
          };
        }),
      );
    } else if (source === "form") {
      const slug = String(element.attribs["data-form-slug"] || arg || "")
        .trim()
        .toLowerCase();
      if (!options.editing) {
        element.attribs["data-vb-form"] = slug;
        if (element.attribs["data-submit-class"]) {
          element.attribs["data-vb-submit-class"] = element.attribs["data-submit-class"];
        }
        $(element).empty();
        continue;
      }
      await connectDb();
      const form = slug ? await Form.findOne({ slug, deleted_at: null }).lean() : null;
      if (!form) {
        $(element).html(
          `<div class="vb-placeholder">Choose a form in the Properties panel (Form Builder).</div>`,
        );
        continue;
      }
      const [rows, defCurrency, currencies] = await Promise.all([
        resolveFormRows((form.content as FormRow[]) ?? []),
        getDefaultCurrency(),
        listCurrencies(),
      ]);
      $(element).html(
        renderFormPreviewHtml(
          form,
          rows,
          defCurrency.code,
          currencySymbolMap(currencies),
          element.attribs["data-submit-class"] || "th-btn style3",
        ),
      );
    } else if (source === "categories") {
      const parts = String(element.attribs["data-source"]).split(":");
      const type = (parts[1] || "all").toLowerCase();
      const limit = Math.min(50, Math.max(1, Number(parts[2]) || 24));
      await connectDb();
      const filter = type && type !== "all" ? { type } : {};
      const cats = await Category.find(filter)
        .sort({ is_featured: -1, name: 1 })
        .limit(limit)
        .lean();
      if (cats.length === 0 && options.editing) continue;
      if (element.tagName === "select") {
        const placeholder = $(element)
          .children("option")
          .toArray()
          .find((opt) => (opt as Element).attribs.disabled !== undefined || (opt as Element).attribs.value === "");
        $(element).empty();
        if (placeholder) $(element).append(placeholder);
        for (const cat of cats) {
          $(element).append($("<option></option>").attr("value", cat.slug).text(cat.name));
        }
        continue;
      }
      const imgIds = cats.map((c) => c.featured_image).filter(Boolean);
      const files = imgIds.length
        ? await FileModel.find({ _id: { $in: imgIds } }).select("path").lean()
        : [];
      const imgMap = new Map(files.map((f) => [String(f._id), mediaUrl(f.path)]));
      const counts = new Map<string, number>();
      if (type === "blog") {
        const agg = await Blog.aggregate<{ _id: unknown; count: number }>([
          { $match: { deleted_at: null, published_at: { $ne: null, $lte: options.now } } },
          { $unwind: "$categories" },
          { $group: { _id: "$categories", count: { $sum: 1 } } },
        ]);
        for (const row of agg) counts.set(String(row._id), row.count);
      } else if (type === "product") {
        const agg = await Product.aggregate<{ _id: unknown; count: number }>([
          { $match: { deleted_at: null } },
          { $unwind: "$categories" },
          { $group: { _id: "$categories", count: { $sum: 1 } } },
        ]);
        for (const row of agg) counts.set(String(row._id), row.count);
      }
      const hrefBase =
        type === "blog"
          ? (slug: string) => `/category/${slug}`
          : type === "product"
            ? (slug: string) => `/shop?category=${slug}`
            : (slug: string) => `/tour?category=${slug}`;
      fillItems(
        $,
        $(element),
        cats.map((cat) => {
          const n = counts.get(String(cat._id)) ?? 0;
          return {
            name: cat.name,
            title: cat.name,
            slug: cat.slug,
            image: cat.featured_image ? (imgMap.get(String(cat.featured_image)) ?? "") : "",
            alt: cat.name,
            url: hrefBase(cat.slug),
            link: hrefBase(cat.slug),
            count: n > 0 ? `(${n})` : "",
          };
        }),
      );
    } else if (source === "currencies") {
      const currencies = await listCurrencies();
      if (currencies.length === 0) continue;
      if (element.tagName === "select") {
        $(element).empty();
        for (const c of currencies) {
          const opt = $("<option></option>").attr("value", c.code).text(`${c.code} (${c.symbol})`);
          if (c.isDefault) opt.attr("selected", "selected");
          $(element).append(opt);
        }
      }
    } else if (source === "plans") {
      const plans = await listWebsitePlans({ activeOnly: true }).catch(() => []);
      if (plans.length === 0 && options.editing) continue;
      if (plans.length > 0) {
        fillItems(
          $,
          $(element),
          plans.map((p) => {
            const typeLabel =
              p.websiteType === "ecommerce"
                ? "E-Commerce Stores"
                : p.websiteType === "informative"
                  ? "Business & Informative"
                  : p.isCustom
                    ? "Tailored Solutions"
                    : "All Websites";
            return {
              title: p.name,
              slug: p.slug,
              tagline: p.tagline,
              badge: p.badge || (p.isPopular ? "Popular" : p.isCustom ? "Customised" : ""),
              type_label: typeLabel,
              currency: p.currency,
              currency_symbol: p.currencySymbol,
              is_custom: p.isCustom ? "true" : "false",
              monthly_price: String(p.monthlyPrice),
              yearly_price: String(p.yearlyPrice),
              monthly_formatted: `${p.currencySymbol}${p.monthlyPrice}`,
              yearly_formatted: `${p.currencySymbol}${p.yearlyPrice}`,
              price_display: p.isCustom ? "Custom" : `${p.currencySymbol}${p.monthlyPrice}`,
              period_display: p.isCustom ? "On Request" : "/month",
              monthly_note: p.isCustom
                ? "Scoped to your business requirements"
                : "Billed monthly · Cancel anytime",
              monthly_equiv: p.isCustom
                ? "Dedicated engineering, apps & custom modules"
                : p.yearlyPrice > 0
                  ? `${p.currencySymbol}${Math.round(p.yearlyPrice / 12)}/mo billed yearly`
                  : "",
              savings_text: p.isCustom
                ? "Custom Quote"
                : p.yearlySavingsPercent > 0
                  ? `Save ${p.yearlySavingsPercent}%`
                  : "",
              trial_text: p.trialDays > 0 ? `${p.trialDays}-Day Free Trial Included` : "",
              has_trial: p.trialDays > 0 ? "true" : "false",
              trial_days: String(p.trialDays || 0),
              features: p.features.join("\n"),
              website_type: p.websiteType,
              card_class: p.isPopular
                ? "plan-card is-popular"
                : p.isCustom
                  ? "plan-card is-custom"
                  : "plan-card",
              cta_label: p.isCustom
                ? "Request Custom Quote →"
                : p.trialDays > 0
                  ? `Try ${p.trialDays} Days Free — ${p.currencySymbol}${p.monthlyPrice}/mo →`
                  : `Start Monthly — ${p.currencySymbol}${p.monthlyPrice}/mo →`,
              cta_class: p.isPopular
                ? "btn btn--primary btn--lg btn--block"
                : "btn btn--outline btn--lg btn--block",
              url: p.isCustom ? "/contact?plan=custom" : `/admin/register?plan=${p.slug}`,
            };
          }),
        );
      }
    }
  }

  // <img data-site-logo="header_logo_light">: the logo from Website Setting, when one is saved.
  const logoImages = $("img[data-site-logo]").toArray();
  if (logoImages.length > 0) {
    const logos = (await getWebsiteSettings()).store_logo as Record<string, string | undefined>;
    for (const node of logoImages) {
      const element = node as Element;
      const url = logos[String(element.attribs["data-site-logo"])];
      if (url) {
        element.attribs.src = url;
        delete element.attribs.srcset;
      }
    }
  }

  $("form[data-form]").each((_, element) => {
    element.attribs["data-site-form"] = String(element.attribs["data-form"] || "contact");
    element.attribs.action = "/api/inquiries";
    element.attribs.method = "post";
    element.attribs.novalidate = "";
    delete element.attribs["data-form"];
  });
}

// ── Sections and layout ────────────────────────────────────────────────────

const CSS_LENGTH = /^-?\d+(?:\.\d+)?(?:%|px|rem|em)$/;
const CSS_COLOR = /^(#[0-9a-f]{3,8}|rgba?\([^;{}]+\)|hsla?\([^;{}]+\)|var\(--[\w-]+\))$/i;

function appendStyle(element: Element, decl: string) {
  const cur = element.attribs.style ?? "";
  const sep = cur && !cur.trim().endsWith(";") ? ";" : "";
  element.attribs.style = `${cur}${sep}${decl}`;
}

function sliderCols(opts: Record<string, unknown>): { sm: number; md: number; xl: number; gap: number } | null {
  const num = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 1 ? Math.min(12, n) : null;
  };
  const base = num(opts.slidesPerView) ?? 1;
  const bp = opts.breakpoints && typeof opts.breakpoints === "object" && !Array.isArray(opts.breakpoints)
    ? (opts.breakpoints as Record<string, Record<string, unknown>>)
    : {};
  const entries = Object.entries(bp)
    .map(([k, v]) => [Number(k), v && typeof v === "object" ? num(v.slidesPerView) : null] as const)
    .filter((entry): entry is readonly [number, number] => Number.isFinite(entry[0]) && entry[1] !== null)
    .sort((a, b) => a[0] - b[0]);
  const pick = (maxBp: number, fallback: number) => {
    let best = fallback;
    for (const [bpWidth, cols] of entries) {
      if (bpWidth <= maxBp) best = cols;
    }
    return best;
  };
  const sm = pick(575, base);
  const md = pick(1199, sm);
  const xl = pick(99999, md);
  if (sm <= 1 && md <= 1 && xl <= 1) return null;
  const gapRaw = Number(opts.spaceBetween);
  const gap = Number.isFinite(gapRaw) && gapRaw >= 0 ? Math.min(80, gapRaw) : 24;
  return { sm, md, xl, gap };
}

/**
 * Applies JS-driven visual attributes (data-mask-src, data-bg-src, data-bg-color,
 * shape-mockup offsets, and multi-column Swiper layout when editing without JS).
 */
function applyThemeVisualAttrs($: Doc, editing = false) {
  $("[data-mask-src]").each((_, node) => {
    const element = node as Element;
    const url = element.attribs["data-mask-src"]?.trim();
    if (!url) return;
    const safe = url.replace(/["\\]/g, "");
    $(element).addClass("bg-mask");
    if (!/mask-image\s*:/i.test(element.attribs.style ?? "")) {
      appendStyle(element, `mask-image:url("${safe}");-webkit-mask-image:url("${safe}");`);
    }
  });

  $(BG_ATTRS.map((attr) => `[${attr}]`).join(",")).each((_, node) => {
    const element = node as Element;
    const url = BG_ATTRS.map((attr) => element.attribs[attr]?.trim()).find(Boolean);
    if (!url) return;
    $(element).addClass("background-image");
    if (!/background-image\s*:/i.test(element.attribs.style ?? "")) {
      appendStyle(element, `background-image:url("${url.replace(/["\\]/g, "")}");`);
    }
  });

  $("[data-bg-color]").each((_, node) => {
    const element = node as Element;
    const color = element.attribs["data-bg-color"]?.trim();
    if (!color || !CSS_COLOR.test(color)) return;
    if (!/background-color\s*:/i.test(element.attribs.style ?? "")) {
      appendStyle(element, `background-color:${color};`);
    }
  });

  $(".shape-mockup").each((_, node) => {
    const element = node as Element;
    const parts: string[] = [];
    for (const side of ["top", "right", "bottom", "left"] as const) {
      const val = element.attribs[`data-${side}`]?.trim();
      if (val && CSS_LENGTH.test(val)) parts.push(`${side}:${val};`);
    }
    if (parts.length > 0) {
      appendStyle(element, parts.join(""));
      $(element).parent().addClass("shape-mockup-wrap");
    }
  });

  if (editing) {
    $(".swiper[data-slider-options]").each((_, node) => {
      const element = node as Element;
      const raw = element.attribs["data-slider-options"];
      if (!raw) return;
      try {
        const opts = JSON.parse(raw) as Record<string, unknown>;
        const cols = sliderCols(opts);
        if (!cols) return;
        element.attribs["data-vb-slides"] = "1";
        appendStyle(
          element,
          `--vb-slides-sm:${cols.sm};--vb-slides-md:${cols.md};--vb-slides-xl:${cols.xl};--vb-slide-gap:${cols.gap}px;`,
        );
      } catch {}
    });
  }
}

function applyCurrencyToken($: Doc, symbol: string) {
  const walk = (nodes: AnyNode[]) => {
    for (const node of nodes) {
      if (node.type === "text") {
        const textNode = node as unknown as { data: string };
        if (textNode.data.includes("{{")) {
          textNode.data = textNode.data.replace(/\{\{\s*currency\s*\}\}/gi, symbol);
        }
      } else if ("children" in node && Array.isArray((node as Element).children)) {
        walk((node as Element).children);
      }
    }
  };
  walk($.root().contents().toArray());
}

async function buildSection(
  theme: LoadedTheme,
  type: string,
  props: Record<string, unknown>,
  options: RenderOptions & { className?: string },
): Promise<Doc | null> {
  const entry = theme.sections.get(type);
  if (!entry) return null;
  const $ = cheerio.load(entry.html, null, false);
  expandPartials($, theme.partials);
  const root = $("[data-section]").first();
  applyFields(
    $,
    root.get(0) as Element,
    entry.def.fields,
    cleanThemeProps(entry.def.fields, props),
    options,
  );
  if (options.className) root.addClass(options.className);
  await applyData($, options);
  const defCurrency = await getDefaultCurrency();
  applyCurrencyToken($, defCurrency.symbol);
  rewriteUrls($);
  applyThemeVisualAttrs($, Boolean(options.editing));
  responsiveImages($);
  if (options.path) markActive($, options.path);
  stripMarkers($);
  return $;
}

/** HTML of one theme section with the page's values filled in. */
export async function renderThemeSection(
  theme: LoadedTheme,
  type: string,
  props: Record<string, unknown>,
  options: RenderOptions,
): Promise<string> {
  const $ = await buildSection(theme, type, props, options);
  if (!$)
    return options.editing
      ? `<div class="vb-placeholder">This section (${type.replace(/^theme:/, "").replace(/[<>&"]/g, "")}) is not in the active theme.</div>`
      : "";
  return $.html();
}

function hashKeyPart(value: unknown): string {
  return createHash("sha1").update(JSON.stringify(value ?? null)).digest("hex").slice(0, 16);
}

async function renderSectionNodesUncached(
  theme: LoadedTheme,
  type: string,
  props: Record<string, unknown>,
  options: RenderOptions & { className?: string },
): Promise<LayoutNode[]> {
  const $ = await buildSection(theme, type, props, options);
  if (!$) return [];
  $("[data-vb-form]").each((_, node) => {
    let cur = (node as Element).parent;
    while (cur && cur.type === "tag") {
      (cur as Element).attribs["data-vb-path"] = "";
      cur = cur.parent;
    }
  });
  return toNodesByPath($, $.root().contents().toArray(), null, !options.editing);
}

/** The same section as nodes for React, so the website gets the theme's markup without extra wrappers. */
export async function renderThemeSectionNodes(
  theme: LoadedTheme,
  type: string,
  props: Record<string, unknown>,
  options: RenderOptions & { className?: string },
): Promise<LayoutNode[]> {
  if (options.editing) return renderSectionNodesUncached(theme, type, props, options);
  const stamp = theme.stamp ?? theme.info.version;
  const sig = hashKeyPart({
    props,
    className: options.className ?? "",
    path: options.path ?? "",
    plans: getWebsitePlansCacheEpoch(),
  });
  return siteCached(`theme:sec:v1:${theme.info.id}:${stamp}:${type}:${sig}`, () =>
    renderSectionNodesUncached(theme, type, props, options),
  );
}

/** Renders a contiguous group of theme sections with a single cache lookup for fast SSR. */
export async function renderThemeSectionGroupNodes(
  theme: LoadedTheme,
  items: Array<{ type: string; props: Record<string, unknown>; className?: string }>,
  options: RenderOptions,
): Promise<LayoutNode[]> {
  if (items.length === 0) return [];
  if (items.length === 1) {
    return renderThemeSectionNodes(theme, items[0].type, items[0].props, {
      ...options,
      className: items[0].className,
    });
  }
  const buildAll = async () => {
    const chunks = await Promise.all(
      items.map((item) =>
        renderSectionNodesUncached(theme, item.type, item.props, {
          ...options,
          className: item.className,
        }),
      ),
    );
    return chunks.flat();
  };
  if (options.editing) return buildAll();
  const stamp = theme.stamp ?? theme.info.version;
  const sig = hashKeyPart({
    items,
    path: options.path ?? "",
    plans: getWebsitePlansCacheEpoch(),
  });
  return siteCached(`theme:group:v1:${theme.info.id}:${stamp}:${sig}`, buildAll);
}

/** A piece of the theme layout: plain HTML, or an element on the way to the page content. */
export type LayoutNode =
  | { kind: "html"; tag: string; attrs: Record<string, string>; html: string }
  | { kind: "text"; text: string }
  | { kind: "path"; tag: string; attrs: Record<string, string>; children: LayoutNode[] }
  | { kind: "content"; tag: string; attrs: Record<string, string> }
  | { kind: "form"; slug: string; submitClass?: string };

/** The theme's header, footer and everything else around the page content, ready for React. */
export async function renderThemeLayout(
  theme: LoadedTheme,
  globals: Record<string, unknown>,
  fields: ThemeField[],
  options: RenderOptions,
): Promise<LayoutNode[]> {
  const build = async (): Promise<LayoutNode[]> => {
    const $ = cheerio.load(theme.layout, null, false);
    expandPartials($, theme.partials);
    const root = $.root().get(0) as unknown as Element;
    applyFields($, root, fields, cleanThemeProps(fields, globals), options);
    await applyData($, options);
    const defCurrency = await getDefaultCurrency();
    applyCurrencyToken($, defCurrency.symbol);
    rewriteUrls($);
    applyThemeVisualAttrs($, Boolean(options.editing));
    responsiveImages($);
    if (options.path) markActive($, options.path);
    let content = $("[data-content]").first();
    if (content.length === 0) {
      $.root().append("<main></main>");
      content = $.root().children("main").last();
    }
    stripMarkers($);
    const element = content.get(0) as Element;
    content.attr("id", content.attr("id") || "main");
    // Elements around the content become real elements in React; everything else stays raw HTML.
    let node: AnyNode | null = element.parent;
    while (node && node.type === "tag") {
      (node as Element).attribs["data-vb-path"] = "";
      node = node.parent;
    }
    return toNodesByPath($, $.root().contents().toArray(), element, !options.editing);
  };
  if (options.editing) return build();
  const stamp = theme.stamp ?? theme.info.version;
  const sig = hashKeyPart({ path: options.path ?? "", globals });
  return siteCached(`theme:layout:v1:${theme.info.id}:${stamp}:${sig}`, build);
}

function toNodesByPath(
  $: Doc,
  nodes: AnyNode[],
  content: Element | null,
  compact = false,
): LayoutNode[] {
  const result: LayoutNode[] = [];
  for (const node of nodes) {
    if (node.type === "text") {
      const text = (node as unknown as { data: string }).data;
      if (text.trim()) result.push({ kind: "text", text });
      continue;
    }
    if (node.type !== "tag" && node.type !== "script" && node.type !== "style") continue;
    const element = node as Element;
    if (element.attribs["data-vb-form"] !== undefined) {
      result.push({
        kind: "form",
        slug: element.attribs["data-vb-form"],
        submitClass: element.attribs["data-vb-submit-class"] || undefined,
      });
      continue;
    }
    const onPath = element.attribs["data-vb-path"] !== undefined;
    const attrs = { ...element.attribs };
    delete attrs["data-vb-path"];
    if (element === content) result.push({ kind: "content", tag: element.tagName, attrs });
    else if (onPath)
      result.push({
        kind: "path",
        tag: element.tagName,
        attrs,
        children: toNodesByPath($, element.children, content, compact),
      });
    else {
      const rawHtml = $(element).html() ?? "";
      const html =
        compact && element.tagName !== "pre" && element.tagName !== "script" && element.tagName !== "style"
          ? rawHtml.replace(/>[ \t]*\r?\n[ \t]*</g, "><")
          : rawHtml;
      result.push({ kind: "html", tag: element.tagName, attrs, html });
    }
  }
  return result;
}

function rewritePreviewAssets($: Doc, assetPrefix: string) {
  $("*").each((_, node) => {
    const element = node as Element;
    for (const [key, val] of Object.entries(element.attribs ?? {})) {
      if (typeof val === "string" && val.includes("/theme/assets/")) {
        element.attribs[key] = val.replaceAll("/theme/assets/", assetPrefix);
      }
    }
  });
  $("style").each((_, element) => {
    const css = $(element).text();
    if (css.includes("/theme/assets/")) $(element).text(css.replaceAll("/theme/assets/", assetPrefix));
  });
}

export interface PreviewSampleInput {
  pages?: Array<{
    name?: string;
    slug?: string;
    homepage?: boolean;
    sections: Array<string | { section: string; props?: Record<string, unknown> }>;
  }>;
  menus?: Array<{ location: string; items: Array<{ text: string; link: string }> }>;
}

/**
 * Renders a self-contained static HTML homepage preview of a catalog theme (no database dependency)
 * so registration visitors can inspect real layouts, fonts, CSS, and imagery before creating a site.
 */
export function renderThemePreviewHtml(
  theme: LoadedTheme,
  sample: PreviewSampleInput | null,
  themeIdOverride?: string,
  previewOptions?: { hideScrollbar?: boolean },
): string {
  const assetPrefix = `/api/platform/theme-preview/${encodeURIComponent(themeIdOverride || theme.info.id)}/assets/`;
  const now = new Date();
  const options: RenderOptions = { now, path: "/" };

  const sampleHome = sample?.pages?.find((page) => page.homepage) ?? sample?.pages?.[0];
  const sectionSpecs = sampleHome?.sections?.length
    ? sampleHome.sections.slice(0, 6).map((item) =>
        typeof item === "string"
          ? { type: `theme:${item}`, props: {} }
          : { type: `theme:${item.section}`, props: item.props ?? {} },
      )
    : [...theme.sections.keys()].slice(0, 6).map((type) => ({ type, props: {} }));

  const renderedSections: string[] = [];
  for (const spec of sectionSpecs) {
    const entry = theme.sections.get(spec.type);
    if (!entry) continue;
    const $sec = cheerio.load(entry.html, null, false);
    expandPartials($sec, theme.partials);
    const root = $sec("[data-section]").first();
    if (root.length > 0) {
      applyFields(
        $sec,
        root.get(0) as Element,
        entry.def.fields,
        cleanThemeProps(entry.def.fields, spec.props),
        options,
      );
    }
    applyCurrencyToken($sec, "$");
    rewriteUrls($sec);
    applyThemeVisualAttrs($sec, false);
    rewritePreviewAssets($sec, assetPrefix);
    stripMarkers($sec);
    renderedSections.push($sec.html() ?? "");
  }

  const bodyContent =
    renderedSections.join("\n") ||
    `<div style="padding:4rem 1.5rem;text-align:center;font-family:system-ui,sans-serif">
       <h2 style="margin:0 0 0.5rem">${escHtml(theme.info.name)}</h2>
       <p style="margin:0;color:#64748b">Theme layout ready (${theme.sections.size} sections available).</p>
     </div>`;

  const $layout = cheerio.load(theme.layout || "<main data-content></main>", null, false);
  expandPartials($layout, theme.partials);
  const layoutRoot = $layout.root().get(0) as unknown as Element;
  applyFields(
    $layout,
    layoutRoot,
    theme.globalFields,
    cleanThemeProps(theme.globalFields, {}),
    options,
  );
  for (const menu of sample?.menus ?? []) {
    if (!menu.items?.length) continue;
    const menuItems: MenuItem[] = menu.items.slice(0, 20).map((item, idx) => ({
      id: `p${idx}`,
      text: item.text,
      slug: "",
      type: "custom",
      key: "",
      link: item.link || "/",
      icon: "",
      children: [],
    }));
    $layout(`[data-menu="${menu.location}"]`).each((_, el) => {
      fillMenu($layout, $layout(el), menuItems);
    });
  }
  applyCurrencyToken($layout, "$");
  rewriteUrls($layout);
  applyThemeVisualAttrs($layout, false);
  rewritePreviewAssets($layout, assetPrefix);
  markActive($layout, "/");

  let content = $layout("[data-content]").first();
  if (content.length === 0) {
    $layout.root().append("<main></main>");
    content = $layout.root().children("main").last();
  }
  stripMarkers($layout);
  content.html(bodyContent);

  const cssLinks = theme.info.css
    .map((file) => {
      const url = file.startsWith("https://")
        ? file
        : themeFileUrl(file, assetVersion(theme, file)).replaceAll("/theme/assets/", assetPrefix);
      return `<link rel="stylesheet" href="${escHtml(url)}">`;
    })
    .join("\n");

  const jsScripts = theme.info.js
    .map((file) => {
      const url = file.startsWith("https://")
        ? file
        : themeFileUrl(file, assetVersion(theme, file)).replaceAll("/theme/assets/", assetPrefix);
      return `<script src="${escHtml(url)}" defer></script>`;
    })
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escHtml(theme.info.name)} — Theme Preview</title>
${cssLinks}
<style>
html, body { overflow-x: clip; }
.preloader, #preloader, [data-preloader] { display: none !important; opacity: 0 !important; pointer-events: none !important; }
${
  previewOptions?.hideScrollbar
    ? `html, body, * { scrollbar-width: none !important; -ms-overflow-style: none !important; }
html::-webkit-scrollbar, body::-webkit-scrollbar, *::-webkit-scrollbar { display: none !important; width: 0 !important; height: 0 !important; }`
    : ""
}
</style>
</head>
<body>
${$layout.html() ?? ""}
<script>window.__THEME_DATA__=${JSON.stringify({ themeId: theme.info.id, preview: true }).replace(/</g, "\\u003c")};</script>
${jsScripts}
<script>
document.addEventListener("click", function (e) {
  var link = e.target && e.target.closest ? e.target.closest("a[href]") : null;
  if (link) e.preventDefault();
}, true);
document.addEventListener("submit", function (e) {
  e.preventDefault();
}, true);
</script>
</body>
</html>`;
}
