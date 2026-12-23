import "server-only";
import { createHash } from "crypto";
import { LRUCache } from "lru-cache";
import { createLogger } from "@/lib/logger";

const logger = createLogger("minify");

/** Minified copies by content, so each file is minified once per change. */
const cache = new LRUCache<string, string>({ maxSize: 20 * 1024 * 1024, sizeCalculation: (value) => value.length || 1 });

/**
 * Minifies CSS or JavaScript with esbuild: whitespace, comments (licence comments stay) and
 * local names. Top-level names of a plain script are kept, as other scripts may use them.
 * A file esbuild cannot read is returned unchanged.
 */
export async function minify(code: string, loader: "css" | "js"): Promise<string> {
  if (!code.trim()) return code;
  const key = `${loader}:${createHash("sha1").update(code).digest("hex")}`;
  const known = cache.get(key);
  if (known !== undefined) return known;
  let out = code;
  try {
    const { transform } = await import("esbuild");
    out = (await transform(code, { loader, minify: true, legalComments: "inline", charset: "utf8" })).code;
  } catch (error) {
    logger.warn(`Could not minify a ${loader} file; it is sent as it is`, { error: (error as Error).message?.slice(0, 200) });
  }
  cache.set(key, out);
  return out;
}
