import "server-only";
import fs from "fs/promises";
import path from "path";
import postcss from "postcss";
import prefixer from "postcss-prefix-selector";
import { createLogger } from "@/lib/logger";
import type { LoadedTheme } from "./loader";

const logger = createLogger("theme");

/** Container name of the canvas frame (see .vb-frame in globals.css). */
const CONTAINER = "vbframe";

/**
 * Width media queries become container queries on the canvas frame, so the Tablet and Mobile
 * views show the theme's small-screen layout even though the browser window is wide.
 */
const toContainerQueries: postcss.Plugin = {
  postcssPlugin: "theme-container-queries",
  AtRule: {
    media(rule) {
      const params = rule.params
        .trim()
        .replace(/^only\s+/i, "")
        .replace(/^(screen|all)\s+and\s+/i, "");
      if (!/^(\(\s*(min|max)-width\s*:\s*[\d.]+(px|em|rem)\s*\)\s*(and\s*)?)+$/i.test(params))
        return;
      rule.name = "container";
      rule.params = `${CONTAINER} ${params}`;
    },
  },
};

/** Class on the editor canvas. The theme's styles apply only inside it, so the editor's own screens stay as they are. */
export const SCOPE = ".vb-theme";

const remote = new Map<string, string>();

async function readSheet(
  theme: LoadedTheme,
  file: string,
): Promise<{ css: string; base: string } | null> {
  if (file.startsWith("https://")) {
    if (!remote.has(file)) {
      try {
        const response = await fetch(file, { signal: AbortSignal.timeout(5000) });
        remote.set(file, response.ok ? await response.text() : "");
      } catch (error) {
        logger.warn(`Could not load ${file} for the editor: ${(error as Error).message}`);
        return null;
      }
    }
    return { css: remote.get(file) ?? "", base: file };
  }
  const relative = file.replace(/^(\.\/)+/, "").replace(/^assets\//, "");
  const target = path.join(theme.dir, "assets", relative);
  if (!target.startsWith(path.join(theme.dir, "assets") + path.sep)) return null;
  try {
    return { css: await fs.readFile(target, "utf8"), base: `/theme/assets/${relative}` };
  } catch {
    return null;
  }
}

/**
 * Limits a stylesheet to elements inside `prefix`: html, body and :root rules land on the
 * wrapper itself, url(...) become absolute (the copy is served from another address) and,
 * with `containerQueries`, width media queries become container queries on the editor frame.
 */
export async function scopeStylesheet(
  css: string,
  base: string,
  prefix: string,
  containerQueries = false,
): Promise<string> {
  const cleanedCss = css.replace(/^\s*@(?:use|forward)\s+[^;\r\n]+;/gim, "");
  const result = await postcss([
    ...(containerQueries ? [toContainerQueries] : []),
    prefixer({
      prefix,
      transform(scope, selector, prefixed) {
        if (/^(html|body|:root)$/i.test(selector)) return scope;
        if (/^(html|body|:root)\s+/i.test(selector))
          return selector.replace(/^(html|body|:root)\s+/i, `${scope} `);
        if (/^(html|body)[.[#:]/i.test(selector)) return selector.replace(/^(html|body)/i, scope);
        return prefixed;
      },
    }),
  ]).process(absoluteUrls(cleanedCss, base), { from: undefined });
  return result.css;
}

/** Makes url(...) inside a stylesheet absolute, since the scoped copy is served from another address. */
function absoluteUrls(css: string, base: string): string {
  return css.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/gi, (match, quote: string, url: string) => {
    if (/^(data:|#|[a-z][\w+.-]*:|\/)/i.test(url)) return match;
    const resolved = new URL(url, base.startsWith("https://") ? base : `http://site${base}`);
    const value = base.startsWith("https://") ? resolved.href : resolved.pathname + resolved.search;
    return `url(${quote}${value}${quote})`;
  });
}

const cache = new Map<string, { stamp: string; css: string }>();

/** All of the theme's stylesheets, limited to the editor canvas. */
export async function scopedThemeCss(theme: LoadedTheme): Promise<string> {
  const stamps = await Promise.all(
    theme.info.css.map(async (file) => {
      if (file.startsWith("https://")) return file;
      try {
        return String(
          (
            await fs.stat(
              path.join(theme.dir, "assets", file.replace(/^(\.\/)+/, "").replace(/^assets\//, "")),
            )
          ).mtimeMs,
        );
      } catch {
        return "missing";
      }
    }),
  );
  const stamp = `${theme.info.id}|${stamps.join("|")}`;
  const hit = cache.get(theme.info.id);
  if (hit && hit.stamp === stamp) return hit.css;

  const parts: string[] = [];
  for (const file of theme.info.css) {
    const sheet = await readSheet(theme, file);
    if (!sheet) continue;
    try {
      parts.push(`/* ${file} */\n${await scopeStylesheet(sheet.css, sheet.base, SCOPE, true)}`);
    } catch (error) {
      logger.warn(`Could not scope ${file}: ${(error as Error).message}`);
    }
  }
  const css = parts.join("\n");
  cache.set(theme.info.id, { stamp, css });
  return css;
}
