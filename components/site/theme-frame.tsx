import { createElement, type CSSProperties, type ReactNode } from "react";
import type { LayoutNode } from "@/lib/theme/render";

const VOID = new Set([
  "area",
  "base",
  "br",
  "col",
  "embed",
  "hr",
  "img",
  "input",
  "link",
  "meta",
  "source",
  "track",
  "wbr",
]);
const ATTR_NAMES: Record<string, string> = {
  class: "className",
  for: "htmlFor",
  tabindex: "tabIndex",
  readonly: "readOnly",
  maxlength: "maxLength",
  colspan: "colSpan",
  rowspan: "rowSpan",
  autocomplete: "autoComplete",
  srcset: "srcSet",
  crossorigin: "crossOrigin",
  novalidate: "noValidate",
  autoplay: "autoPlay",
  playsinline: "playsInline",
  enctype: "encType",
  accesskey: "accessKey",
  contenteditable: "contentEditable",
  spellcheck: "spellCheck",
};

function styleObject(text: string): CSSProperties {
  const style: Record<string, string> = {};
  for (const part of text.split(";")) {
    const index = part.indexOf(":");
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name || !value) continue;
    style[
      name.startsWith("--")
        ? name
        : name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())
    ] = value;
  }
  return style as CSSProperties;
}

function reactAttrs(attrs: Record<string, string>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(attrs)) {
    if (/^on/i.test(name)) continue;
    if (name === "style") result.style = styleObject(value);
    else
      result[ATTR_NAMES[name] ?? name] =
        value === "" && !name.startsWith("data-") && !name.startsWith("aria-") ? true : value;
  }
  return result;
}

/**
 * The theme's layout around the page content. Elements on the way down to the content
 * become React elements; everything else is the theme's HTML as it was written.
 */
export function ThemeFrame({
  nodes,
  children,
  contentClassName,
  renderForm,
}: {
  nodes: LayoutNode[];
  children: ReactNode;
  contentClassName?: string;
  renderForm?: (slug: string, key: number, submitClass?: string) => ReactNode;
}) {
  return <>{nodes.map((node, index) => renderNode(node, index, children, contentClassName, renderForm))}</>;
}

function renderNode(
  node: LayoutNode,
  key: number,
  children: ReactNode,
  contentClassName?: string,
  renderForm?: (slug: string, key: number, submitClass?: string) => ReactNode,
): ReactNode {
  if (node.kind === "text") return node.text;
  if (node.kind === "form") return renderForm ? renderForm(node.slug, key, node.submitClass) : null;
  const attrs = reactAttrs(node.attrs);
  if (node.kind === "content") {
    const className = [attrs.className, contentClassName].filter(Boolean).join(" ");
    return createElement(node.tag, { ...attrs, key, className: className || undefined }, children);
  }
  if (node.kind === "path") {
    return createElement(
      node.tag,
      { ...attrs, key },
      node.children.map((child, index) =>
        renderNode(child, index, children, contentClassName, renderForm),
      ),
    );
  }
  if (node.tag === "script") {
    // React does not run scripts it renders; as plain HTML the browser runs them on page load.
    const attributes = Object.entries(node.attrs)
      .map(([name, value]) =>
        value === "" ? name : `${name}="${value.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"`,
      )
      .join(" ");
    return createElement("div", {
      key,
      hidden: true,
      dangerouslySetInnerHTML: {
        __html: `<script${attributes ? ` ${attributes}` : ""}>${node.html}</script>`,
      },
    });
  }
  if (VOID.has(node.tag)) return createElement(node.tag, { ...attrs, key });
  return createElement(node.tag, { ...attrs, key, dangerouslySetInnerHTML: { __html: node.html } });
}
