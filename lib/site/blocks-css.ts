import "server-only";
import fs from "fs/promises";
import path from "path";
import { createLogger } from "@/lib/logger";
import { minify } from "@/lib/assets/minify";
import { scopeStylesheet } from "@/lib/theme/scoped-css";

const logger = createLogger("blocks-css");

/** Wrapper class around built-in content (blocks, blog pages, forms) on a theme website. */
export const BUILTIN_SCOPE = "sa-blocks";

const PUBLIC = path.join(/* turbopackIgnore: true */ process.cwd(), "public");
/** The built-in website styles, in the order the built-in design loads them. */
const SHEETS = ["vendor/coreui/coreui.min.css", "vendor/bootstrap-icons/bootstrap-icons.min.css", "site/site.css"];

let cached: { version: string; css: string } | null = null;

/** Changes whenever one of the source files changes, for long browser caching. */
export async function blocksCssVersion(): Promise<string> {
  const stamps = await Promise.all(SHEETS.map((file) => fs.stat(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ PUBLIC, file)).then((stat) => `${stat.size.toString(36)}${Math.floor(stat.mtimeMs).toString(36)}`, () => "x")));
  return stamps.join("");
}

/**
 * The built-in styles limited to `.sa-blocks`, so built-in blocks look right on a theme
 * website without the theme's own sections being touched.
 */
export async function blocksCss(): Promise<{ version: string; css: string }> {
  const version = await blocksCssVersion();
  if (cached && cached.version === version) return cached;
  const parts: string[] = [];
  for (const file of SHEETS) {
    try {
      const css = await fs.readFile(/* turbopackIgnore: true */ path.join(/* turbopackIgnore: true */ PUBLIC, file), "utf8");
      parts.push(await scopeStylesheet(css, `/${file}`, `.${BUILTIN_SCOPE}`));
    } catch (error) {
      logger.warn(`Could not prepare ${file} for theme pages: ${(error as Error).message}`);
    }
  }
  // The wrapper sits inside the theme's page: it keeps the theme's background and font family.
  parts.push(`.${BUILTIN_SCOPE}{background-color:transparent;font-size:1rem;font-family:var(--site-font,inherit)}`);
  const css = await minify(parts.join("\n"), "css");
  cached = { version, css };
  return cached;
}
