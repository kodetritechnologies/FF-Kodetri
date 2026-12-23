import "server-only";
import fs from "fs";
import path from "path";
import { unzipSync } from "fflate";
import { siteDataDir } from "@/lib/data-dir";
import { TEXT_EXTENSIONS, UPLOAD_EXTENSIONS } from "@/lib/theme-editor/files";
import {
  baseUploadedThemesRoot,
  clearThemeMemoryCache,
  findUploadedThemeDir,
  THEMES_ROOT,
  uploadedThemeDir,
  uploadedThemesSiteDir,
} from "@/lib/theme/loader";

const ALLOWED_EXTS = new Set([...TEXT_EXTENSIONS, ...UPLOAD_EXTENSIONS, "map", "mp3"]);
const MAX_ZIP_BYTES = 50 * 1024 * 1024;
const MAX_EXTRACTED_BYTES = 100 * 1024 * 1024;
const MAX_ENTRIES = 2000;
const THEME_ID_RE = /^[a-z0-9][a-z0-9_-]{0,62}$/i;

export class ThemeUploadError extends Error {}

export function sanitizeThemeId(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/\.zip$/i, "")
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^[-_]+|[-_]+$/g, "")
    .slice(0, 63);
}

export interface UploadedThemeResult {
  themeId: string;
  name: string;
  version: string;
  fileCount: number;
  dir: string;
}

function parseAndValidateThemeZip(input: {
  zipBuffer: Buffer;
  fileName: string;
  customId?: string;
}) {
  if (input.zipBuffer.byteLength === 0) throw new ThemeUploadError("The uploaded archive is empty.");
  if (input.zipBuffer.byteLength > MAX_ZIP_BYTES) {
    throw new ThemeUploadError(`"${input.fileName}" exceeds the 50 MB ZIP limit.`);
  }

  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(new Uint8Array(input.zipBuffer));
  } catch {
    throw new ThemeUploadError(`"${input.fileName}" is not a valid ZIP archive.`);
  }

  const rawFiles: Array<{ rel: string; data: Uint8Array }> = [];
  let totalBytes = 0;

  for (const [entryName, data] of Object.entries(unzipped)) {
    const normalized = entryName.replace(/\\/g, "/").replace(/^\.\//, "");
    if (!normalized || normalized.endsWith("/")) continue;
    const segments = normalized.split("/");
    if (
      segments[0] === "__MACOSX" ||
      segments.some((seg) => !seg || seg === "." || seg === ".." || seg.startsWith("."))
    ) {
      continue;
    }
    rawFiles.push({ rel: normalized, data });
    if (rawFiles.length > MAX_ENTRIES) {
      throw new ThemeUploadError(`"${input.fileName}" has more than ${MAX_ENTRIES} files.`);
    }
    totalBytes += data.byteLength;
    if (totalBytes > MAX_EXTRACTED_BYTES) {
      throw new ThemeUploadError(`"${input.fileName}" unpacks past the 100 MB limit.`);
    }
  }

  if (rawFiles.length === 0) {
    throw new ThemeUploadError(`"${input.fileName}" contains no theme files.`);
  }

  const firstSegments = new Set(rawFiles.map((f) => f.rel.split("/")[0]));
  const allInsideFolder = rawFiles.every((f) => f.rel.includes("/"));
  const wrapperFolder =
    firstSegments.size === 1 && allInsideFolder ? rawFiles[0].rel.split("/")[0] : "";

  const files = rawFiles.map((f) => ({
    rel: wrapperFolder ? f.rel.slice(wrapperFolder.length + 1) : f.rel,
    data: f.data,
  }));

  let manifestBytes: Uint8Array | null = null;
  for (const file of files) {
    if (!file.rel || file.rel.startsWith("/")) {
      throw new ThemeUploadError(`Invalid path inside "${input.fileName}".`);
    }
    const ext = file.rel.includes(".") ? file.rel.split(".").pop()!.toLowerCase() : "";
    if (!ALLOWED_EXTS.has(ext)) {
      throw new ThemeUploadError(
        `File "${file.rel}" in "${input.fileName}" has an unsupported file type (.${ext || "none"}).`,
      );
    }
    if (file.rel === "theme.json") manifestBytes = file.data;
  }

  if (!manifestBytes) {
    throw new ThemeUploadError(`"${input.fileName}" is missing theme.json at the theme root.`);
  }

  let manifest: Record<string, unknown>;
  try {
    const parsed = JSON.parse(Buffer.from(manifestBytes).toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("theme.json must be a JSON object.");
    }
    manifest = parsed as Record<string, unknown>;
  } catch (error) {
    throw new ThemeUploadError(`Invalid theme.json in "${input.fileName}": ${(error as Error).message}`);
  }

  const candidateId =
    input.customId?.trim() ||
    wrapperFolder ||
    (typeof manifest.id === "string" ? manifest.id : "") ||
    input.fileName;
  const themeId = sanitizeThemeId(candidateId);
  if (!themeId || !THEME_ID_RE.test(themeId)) {
    throw new ThemeUploadError(`Could not derive a valid theme folder name from "${candidateId}".`);
  }

  return {
    themeId,
    name: typeof manifest.name === "string" && manifest.name.trim() ? manifest.name.trim() : themeId,
    version: typeof manifest.version === "string" && manifest.version.trim() ? manifest.version.trim() : "1.0.0",
    files,
  };
}

function writeThemeFiles(input: {
  files: Array<{ rel: string; data: Uint8Array }>;
  parentDir: string;
  targetDir: string;
  themeId: string;
  fileName: string;
  overwrite?: boolean;
}) {
  if (fs.existsSync(input.targetDir) && !input.overwrite) {
    throw new ThemeUploadError(
      `Theme "${input.themeId}" already exists. Enable Overwrite or use a different folder name.`,
    );
  }

  const tempDir = path.join(input.parentDir, `.tmp-${input.themeId}-${process.pid}-${Date.now()}`);
  fs.mkdirSync(tempDir, { recursive: true });
  try {
    for (const file of input.files) {
      const dest = path.resolve(tempDir, ...file.rel.split("/"));
      if (!dest.startsWith(tempDir + path.sep)) {
        throw new ThemeUploadError(`Unsafe path "${file.rel}" in "${input.fileName}".`);
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, file.data);
    }
    if (fs.existsSync(input.targetDir)) {
      fs.rmSync(input.targetDir, { recursive: true, force: true });
    }
    fs.renameSync(tempDir, input.targetDir);
  } catch (error) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    throw error;
  }

  clearThemeMemoryCache();
}

/**
 * Extracts a `.zip` theme package into `public/uploads/theme/<adminId>/<websiteId>/<themeId>/`.
 */
export function installThemeFromZip(input: {
  zipBuffer: Buffer;
  fileName: string;
  adminId: string;
  websiteId: string;
  customId?: string;
  overwrite?: boolean;
}): UploadedThemeResult {
  const parsed = parseAndValidateThemeZip(input);
  const parentDir = uploadedThemesSiteDir(input.adminId, input.websiteId);
  const targetDir = uploadedThemeDir(input.adminId, input.websiteId, parsed.themeId);
  writeThemeFiles({
    files: parsed.files,
    parentDir,
    targetDir,
    themeId: parsed.themeId,
    fileName: input.fileName,
    overwrite: input.overwrite,
  });
  return {
    themeId: parsed.themeId,
    name: parsed.name,
    version: parsed.version,
    fileCount: parsed.files.length,
    dir: targetDir,
  };
}

/**
 * Extracts a `.zip` theme package into the shared starter catalog `themes/<themeId>/`.
 */
export function installStarterThemeFromZip(input: {
  zipBuffer: Buffer;
  fileName: string;
  customId?: string;
  overwrite?: boolean;
}): UploadedThemeResult {
  const parsed = parseAndValidateThemeZip(input);
  const targetDir = path.join(/* turbopackIgnore: true */ THEMES_ROOT, parsed.themeId);
  writeThemeFiles({
    files: parsed.files,
    parentDir: THEMES_ROOT,
    targetDir,
    themeId: parsed.themeId,
    fileName: input.fileName,
    overwrite: input.overwrite,
  });
  return {
    themeId: parsed.themeId,
    name: parsed.name,
    version: parsed.version,
    fileCount: parsed.files.length,
    dir: targetDir,
  };
}

/** Deletes a per-website uploaded/customized theme folder. Never deletes shared `themes/` starter themes. */
export function deleteUploadedSiteTheme(themeId: string, websiteId: string, adminId?: string | null): boolean {
  let removed = false;
  const uploaded = findUploadedThemeDir(themeId, websiteId, adminId);
  if (uploaded && fs.existsSync(uploaded)) {
    fs.rmSync(uploaded, { recursive: true, force: true });
    removed = true;
  }
  const legacy = siteDataDir(websiteId, "themes", themeId);
  if (fs.existsSync(legacy)) {
    fs.rmSync(legacy, { recursive: true, force: true });
    removed = true;
  }
  if (removed) clearThemeMemoryCache();
  return removed;
}

/** Deletes a starter theme folder under `themes/<themeId>/`. */
export function deleteStarterTheme(themeId: string): boolean {
  if (!THEME_ID_RE.test(themeId)) return false;
  const target = path.join(/* turbopackIgnore: true */ THEMES_ROOT, themeId);
  if (!fs.existsSync(path.join(/* turbopackIgnore: true */ target, "theme.json"))) return false;
  fs.rmSync(target, { recursive: true, force: true });
  clearThemeMemoryCache();
  return true;
}

/** Deletes a theme everywhere in the catalog (`themes/` and any per-website uploaded folders). */
export function deleteCatalogTheme(themeId: string): boolean {
  if (!THEME_ID_RE.test(themeId)) return false;
  let removed = deleteStarterTheme(themeId);
  const root = baseUploadedThemesRoot();
  try {
    for (const ownerEntry of fs.readdirSync(/* turbopackIgnore: true */ root, { withFileTypes: true })) {
      if (!ownerEntry.isDirectory() || ownerEntry.name.startsWith(".")) continue;
      const ownerDir = path.join(/* turbopackIgnore: true */ root, ownerEntry.name);
      for (const siteEntry of fs.readdirSync(/* turbopackIgnore: true */ ownerDir, { withFileTypes: true })) {
        if (!siteEntry.isDirectory() || siteEntry.name.startsWith(".")) continue;
        const target = path.join(/* turbopackIgnore: true */ ownerDir, siteEntry.name, themeId);
        if (fs.existsSync(target)) {
          fs.rmSync(target, { recursive: true, force: true });
          removed = true;
        }
      }
    }
  } catch {}
  if (removed) clearThemeMemoryCache();
  return removed;
}
