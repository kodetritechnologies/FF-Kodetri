import "server-only";
import * as cheerio from "cheerio";
import type { AnyNode, Element } from "domhandler";
import { createElement, Fragment, type ReactNode } from "react";
import { responsiveImgTag, SIZES } from "@/lib/media/responsive";

const PLACEHOLDER = "sa-shortcode";
const VOID = new Set(["img", "br", "hr", "input", "source", "col", "area", "embed", "wbr", "track"]);
const RENAME: Record<string, string> = {
  class: "className",
  for: "htmlFor",
  colspan: "colSpan",
  rowspan: "rowSpan",
  tabindex: "tabIndex",
  frameborder: "frameBorder",
  allowfullscreen: "allowFullScreen",
  srcset: "srcSet",
  crossorigin: "crossOrigin",
  referrerpolicy: "referrerPolicy",
};

/** "color: red; font-size: 2px" → { color: "red", fontSize: "2px" } */
function styleObject(style: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of style.split(";")) {
    const at = part.indexOf(":");
    if (at < 0) continue;
    const key = part.slice(0, at).trim();
    const value = part.slice(at + 1).trim();
    if (!key || !value) continue;
    out[key.startsWith("--") ? key : key.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())] = value;
  }
  return out;
}

function props(element: Element, key: string | number): Record<string, unknown> {
  const out: Record<string, unknown> = { key };
  for (const [name, value] of Object.entries(element.attribs)) {
    if (name === "style") out.style = styleObject(value);
    else out[RENAME[name] ?? name] = value;
  }
  return out;
}

/**
 * Content images load when they come near the screen, except the first one (often the
 * largest thing on the page), which loads straight away. Images that say otherwise keep it.
 */
export function lazyImages(html: string): string {
  let index = 0;
  return html.replace(/<img\b[^>]*>/gi, (tag) => {
    const first = index++ === 0;
    // Uploaded photos also get srcset, so phones download a smaller copy.
    let out = responsiveImgTag(tag, SIZES.content);
    if (!/\sloading=/i.test(out) && !first) out = out.replace(/^<img/i, '<img loading="lazy"');
    if (!/\sdecoding=/i.test(out)) out = out.replace(/^<img/i, '<img decoding="async"');
    return out;
  });
}

/**
 * Renders cleaned HTML in which shortcodes were found. Text without shortcodes stays raw HTML;
 * only the elements that hold a shortcode become React elements, so a shortcode inside a grid
 * column (row → column → shortcode) renders in its place and the HTML around it stays whole.
 *
 * `matches` are the shortcodes in order; `render` turns one into its block.
 */
export function renderWithShortcodes(
  html: string,
  pattern: RegExp,
  render: (match: RegExpMatchArray, key: number) => ReactNode,
): ReactNode {
  html = lazyImages(html);
  const found: RegExpMatchArray[] = [];
  const marked = html.replace(pattern, (...args) => {
    const match = args.slice(0, -2) as unknown as RegExpMatchArray;
    found.push(match);
    return `<${PLACEHOLDER} data-i="${found.length - 1}"></${PLACEHOLDER}>`;
  });
  if (found.length === 0) return html.trim() ? <div className="site-prose" dangerouslySetInnerHTML={{ __html: html }} /> : null;

  const $ = cheerio.load(marked, null, false);
  const holds = (node: AnyNode) => node.type === "tag" && ((node as Element).name === PLACEHOLDER || $(node).find(PLACEHOLDER).length > 0);

  const convert = (node: AnyNode, key: number): ReactNode => {
    if (node.type === "text") return (node as unknown as { data: string }).data;
    if (node.type !== "tag") return null;
    const element = node as Element;
    if (element.name === PLACEHOLDER) return render(found[Number(element.attribs["data-i"])], key);
    if (VOID.has(element.name)) return createElement(element.name, props(element, key));
    if (!holds(node)) return createElement(element.name, { ...props(element, key), dangerouslySetInnerHTML: { __html: $(element).html() ?? "" } });
    return createElement(element.name, props(element, key), ...element.children.map((child, index) => convert(child, index)));
  };

  // Top level: runs of plain HTML stay one block, as before; the rest is converted.
  const out: ReactNode[] = [];
  let run: string[] = [];
  const flush = () => {
    const chunk = run.join("");
    if (chunk.trim()) out.push(<div key={`h${out.length}`} className="site-prose" dangerouslySetInnerHTML={{ __html: chunk }} />);
    run = [];
  };
  $.root()
    .contents()
    .each((index, node) => {
      if (!holds(node)) {
        run.push($.html(node));
        return;
      }
      flush();
      const element = node as Element;
      out.push(
        element.name === PLACEHOLDER ? (
          <Fragment key={`s${index}`}>{convert(node, index)}</Fragment>
        ) : (
          <div key={`s${index}`} className="site-prose">
            {convert(node, index)}
          </div>
        ),
      );
    });
  flush();
  return <>{out}</>;
}
