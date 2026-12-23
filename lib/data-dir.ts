import os from "os";
import path from "path";

/**
 * Returns the writable data directory (`<cwd>/.data` locally, or an `os.tmpdir()`
 * folder on read-only serverless platforms such as Vercel).
 */
export function dataDir(...parts: string[]): string {
  const base = process.env.VERCEL
    ? path.join(/* turbopackIgnore: true */ os.tmpdir(), "standalone-data")
    : path.join(/* turbopackIgnore: true */ process.cwd(), ".data");
  return path.join(/* turbopackIgnore: true */ base, ...parts);
}

/** Per-website writable data directory under `<dataDir>/sites/<websiteId>/...`. */
export function siteDataDir(websiteId: string, ...parts: string[]): string {
  return dataDir("sites", websiteId, ...parts);
}
