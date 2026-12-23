import "server-only";
import fs from "fs";
import path from "path";
import { dataDir, siteDataDir } from "@/lib/data-dir";
import { getWebsiteContext } from "@/lib/tenant/context";
import {
  findUploadedThemeDir,
  installedThemes,
  siteThemeDir,
  THEMES_ROOT,
} from "@/lib/theme/loader";

/**
 * Files of a theme folder for the Code Editor. Every path the browser sends is checked to
 * stay inside themes/<theme>/ (no "..", no hidden files, no symlinks pointing outside).
 * Before a file is changed, renamed or deleted, its old content is copied to
 * .data/theme-backups/<theme>/, where it can be restored for 30 days.
 */

/** Files that open as text in the editor. */
export const TEXT_EXTENSIONS = ["html", "htm", "css", "js", "mjs", "json", "md", "txt", "svg", "xml", "mustache", "hbs"];
/** Files that can be uploaded into a theme but not edited as text. */
export const UPLOAD_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "webp", "avif", "ico", "woff", "woff2", "ttf", "otf", "eot", "mp4", "webm"];
export const MAX_TEXT_BYTES = 1024 * 1024;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const BACKUP_DAYS = 30;
const MAX_BACKUPS_PER_FILE = 50;

export const BACKUP_ROOT = dataDir("theme-backups");

function activeWebsiteId(websiteId?: string | null): string | null {
  return websiteId ?? getWebsiteContext()?.websiteId ?? null;
}

/** A problem the admin can fix; its message is shown as it is. */
export class EditorError extends Error {}

export interface TreeNode {
  name: string;
  path: string;
  type: "file" | "directory";
  size?: number;
  editable?: boolean;
  children?: TreeNode[];
}

const extension = (name: string) => (name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "");
export const isEditable = (name: string) => TEXT_EXTENSIONS.includes(extension(name));
const NAME = /^[A-Za-z0-9][A-Za-z0-9._ -]{0,99}$/;

function themeRoot(theme: string, websiteId?: string | null, writable = false): string {
  const siteId = activeWebsiteId(websiteId);
  if (!installedThemes(siteId).includes(theme)) throw new EditorError("Theme not found.");
  const base = path.join(/* turbopackIgnore: true */ THEMES_ROOT, theme);
  if (!siteId) return base;
  const uploaded = findUploadedThemeDir(theme, siteId);
  if (uploaded) return uploaded;
  const legacyCustom = siteDataDir(siteId, "themes", theme);
  if (fs.existsSync(path.join(/* turbopackIgnore: true */ legacyCustom, "theme.json"))) return legacyCustom;
  if (writable && fs.existsSync(path.join(/* turbopackIgnore: true */ base, "theme.json"))) {
    const custom = siteThemeDir(siteId, theme);
    fs.mkdirSync(path.dirname(custom), { recursive: true });
    fs.cpSync(base, custom, { recursive: true });
    return custom;
  }
  return base;
}

/** "sections/hero.html" → an absolute path inside the theme, or an error. */
export function resolveInTheme(theme: string, relative: string, { mustExist = true, writable = false, websiteId = null as string | null } = {}): string {
  const root = themeRoot(theme, websiteId, writable);
  const clean = String(relative ?? "")
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");
  if (!clean) return root;
  const parts = clean.split("/");
  if (parts.some((part) => !part || part === "." || part === ".." || part.startsWith("."))) throw new EditorError("This path is not allowed.");
  const full = path.resolve(root, ...parts);
  if (!full.startsWith(root + path.sep)) throw new EditorError("This path is not allowed.");
  // Symlinks must not lead out of the theme.
  const realRoot = fs.realpathSync(root);
  let probe = full;
  while (!fs.existsSync(probe)) {
    if (mustExist) throw new EditorError("File not found.");
    probe = path.dirname(probe);
  }
  const real = fs.realpathSync(probe);
  if (real !== realRoot && !real.startsWith(realRoot + path.sep)) throw new EditorError("This path is not allowed.");
  return full;
}

const relativeOf = (theme: string, full: string, websiteId?: string | null) =>
  path.relative(themeRoot(theme, websiteId), full).split(path.sep).join("/");

export function fileTree(theme: string, websiteId?: string | null): TreeNode[] {
  const root = themeRoot(theme, websiteId);
  const walk = (dir: string, depth: number): TreeNode[] => {
    if (depth > 8) return [];
    return fs
      .readdirSync(dir, { withFileTypes: true })
      .filter((entry) => !entry.name.startsWith(".") && entry.name !== "node_modules" && !entry.isSymbolicLink())
      .sort((a, b) => (a.isDirectory() === b.isDirectory() ? a.name.localeCompare(b.name) : a.isDirectory() ? -1 : 1))
      .map((entry) => {
        const full = path.join(dir, entry.name);
        const rel = relativeOf(theme, full, websiteId);
        if (entry.isDirectory()) return { name: entry.name, path: rel, type: "directory" as const, children: walk(full, depth + 1) };
        return { name: entry.name, path: rel, type: "file" as const, size: fs.statSync(full).size, editable: isEditable(entry.name) };
      });
  };
  return walk(root, 0);
}

export interface OpenedFile {
  path: string;
  content: string;
  /** The file's modification time when it was read: saving refuses if it changed since. */
  version: number;
  size: number;
}

export function readText(theme: string, relative: string, websiteId?: string | null): OpenedFile {
  const full = resolveInTheme(theme, relative, { websiteId });
  const stat = fs.statSync(full);
  if (!stat.isFile()) throw new EditorError("This is a folder.");
  if (!isEditable(full)) throw new EditorError("This file type cannot be edited here.");
  if (stat.size > MAX_TEXT_BYTES) throw new EditorError("This file is larger than 1 MB and cannot be opened in the editor.");
  return { path: relativeOf(theme, full, websiteId), content: fs.readFileSync(full, "utf8"), version: Math.floor(stat.mtimeMs), size: stat.size };
}

// ---- backups ---------------------------------------------------------------------------

const BACKUP_NAME = /^\d+__[a-z]+-[A-Za-z0-9_]*\.bak$/;
const backupDir = (theme: string, relative: string, websiteId?: string | null) => {
  const siteId = activeWebsiteId(websiteId);
  const root = siteId ? siteDataDir(siteId, "theme-backups") : BACKUP_ROOT;
  return path.join(root, theme, ...relative.split("/"));
};

/** Copies the current content of a file before it changes. */
function backup(theme: string, full: string, by: string, action: string, websiteId?: string | null) {
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return;
  const dir = backupDir(theme, relativeOf(theme, full, websiteId), websiteId);
  fs.mkdirSync(dir, { recursive: true });
  const tag = `${action}-${by.replace(/[^A-Za-z0-9]+/g, "_").slice(0, 40) || "admin"}`;
  fs.copyFileSync(full, path.join(dir, `${Date.now()}__${tag}.bak`));
  // Keep the newest copies only.
  const copies = fs
    .readdirSync(dir)
    .filter((name) => BACKUP_NAME.test(name))
    .sort((a, b) => Number(a.split("__")[0]) - Number(b.split("__")[0]));
  for (const old of copies.slice(0, Math.max(0, copies.length - MAX_BACKUPS_PER_FILE))) fs.rmSync(path.join(dir, old), { force: true });
}

export interface BackupEntry {
  id: string;
  at: number;
  action: string;
  by: string;
  size: number;
}

export function listBackups(theme: string, relative: string, websiteId?: string | null): BackupEntry[] {
  const full = resolveInTheme(theme, relative, { mustExist: false, websiteId });
  const dir = backupDir(theme, relativeOf(theme, full, websiteId), websiteId);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => BACKUP_NAME.test(name))
    .map((name) => {
      const [stamp, tag] = name.replace(/\.bak$/, "").split("__");
      const [action, ...by] = tag.split("-");
      return { id: name, at: Number(stamp), action, by: by.join("-").replace(/_/g, " "), size: fs.statSync(path.join(dir, name)).size };
    })
    .sort((a, b) => b.at - a.at);
}

function backupFile(theme: string, relative: string, id: string, websiteId?: string | null): string {
  if (!BACKUP_NAME.test(id)) throw new EditorError("Backup not found.");
  const full = resolveInTheme(theme, relative, { mustExist: false, websiteId });
  const file = path.join(backupDir(theme, relativeOf(theme, full, websiteId), websiteId), id);
  if (!fs.existsSync(file)) throw new EditorError("Backup not found.");
  return file;
}

export const readBackup = (theme: string, relative: string, id: string, websiteId?: string | null) =>
  fs.readFileSync(backupFile(theme, relative, id, websiteId), "utf8");

/** Puts a backup back (the current content is backed up first, so a restore can be undone). */
export function restoreBackup(theme: string, relative: string, id: string, by: string, websiteId?: string | null): OpenedFile {
  const content = readBackup(theme, relative, id, websiteId);
  const full = resolveInTheme(theme, relative, { mustExist: false, writable: true, websiteId });
  checkContent(relative, content);
  backup(theme, full, by, "restore", websiteId);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content);
  return readText(theme, relative, websiteId);
}

/** Daily: removes backups older than 30 days. */
export function cleanupBackups(websiteId?: string | null): number {
  const siteId = activeWebsiteId(websiteId);
  const root = siteId ? siteDataDir(siteId, "theme-backups") : BACKUP_ROOT;
  if (!fs.existsSync(root)) return 0;
  const limit = Date.now() - BACKUP_DAYS * 24 * 3600_000;
  let removed = 0;
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        if (fs.readdirSync(full).length === 0) fs.rmdirSync(full);
      } else if (BACKUP_NAME.test(entry.name) && Number(entry.name.split("__")[0]) < limit) {
        fs.rmSync(full, { force: true });
        removed++;
      }
    }
  };
  walk(root);
  return removed;
}

// ---- changes --------------------------------------------------------------------------

/** A JSON file that does not parse (theme.json) would break the website, so it is refused. */
function checkContent(relative: string, content: string) {
  if (Buffer.byteLength(content, "utf8") > MAX_TEXT_BYTES) throw new EditorError("The file would be larger than 1 MB.");
  if (extension(relative) === "json") {
    try {
      JSON.parse(content);
    } catch (error) {
      throw new EditorError(`Not saved: the JSON is not valid (${(error as Error).message}).`);
    }
  }
}

export function saveText(theme: string, relative: string, content: string, version: number | null, by: string, websiteId?: string | null): OpenedFile {
  const full = resolveInTheme(theme, relative, { writable: true, websiteId });
  if (!isEditable(full)) throw new EditorError("This file type cannot be edited here.");
  checkContent(relative, content);
  const current = Math.floor(fs.statSync(full).mtimeMs);
  if (version !== null && current !== version) throw new EditorError("This file was changed by someone else after you opened it. Reload it to see the changes before saving.");
  if (fs.readFileSync(full, "utf8") === content) return readText(theme, relative, websiteId);
  backup(theme, full, by, "save", websiteId);
  fs.writeFileSync(full, content);
  return readText(theme, relative, websiteId);
}

function checkName(name: string) {
  if (!NAME.test(name)) throw new EditorError("Use letters, numbers, dots, dashes, spaces or underscores (not starting with a dot).");
}

export function createEntry(theme: string, folder: string, name: string, type: "file" | "directory", websiteId?: string | null): string {
  checkName(name);
  const parent = resolveInTheme(theme, folder, { writable: true, websiteId });
  if (!fs.statSync(parent).isDirectory()) throw new EditorError("Choose a folder.");
  const full = path.join(parent, name);
  if (fs.existsSync(full)) throw new EditorError("A file or folder with this name exists already.");
  if (type === "directory") fs.mkdirSync(full);
  else {
    if (UPLOAD_EXTENSIONS.includes(extension(name))) throw new EditorError("Images, fonts and videos are added with Upload, not created empty.");
    if (!isEditable(name)) throw new EditorError(`Allowed file types: ${TEXT_EXTENSIONS.join(", ")}.`);
    fs.writeFileSync(full, extension(name) === "json" ? "{}\n" : "");
  }
  return relativeOf(theme, full, websiteId);
}

export function renameEntry(theme: string, relative: string, name: string, by: string, websiteId?: string | null): string {
  checkName(name);
  const full = resolveInTheme(theme, relative, { writable: true, websiteId });
  if (full === themeRoot(theme, websiteId)) throw new EditorError("The theme folder itself cannot be renamed.");
  if (["theme.json", "layout.html"].includes(relativeOf(theme, full, websiteId))) throw new EditorError("theme.json and layout.html are needed by every theme and keep their names.");
  const target = path.join(path.dirname(full), name);
  if (fs.existsSync(target)) throw new EditorError("A file or folder with this name exists already.");
  if (fs.statSync(full).isFile()) {
    const known = isEditable(name) || UPLOAD_EXTENSIONS.includes(extension(name));
    if (!known) throw new EditorError("Keep a file type the editor knows.");
    backup(theme, full, by, "rename", websiteId);
  }
  fs.renameSync(full, target);
  return relativeOf(theme, target, websiteId);
}

export function deleteEntry(theme: string, relative: string, by: string, websiteId?: string | null): void {
  const full = resolveInTheme(theme, relative, { writable: true, websiteId });
  if (full === themeRoot(theme, websiteId)) throw new EditorError("The theme folder itself cannot be deleted.");
  const stat = fs.statSync(full);
  if (stat.isDirectory()) {
    if (fs.readdirSync(full).length) throw new EditorError("Only empty folders can be deleted. Delete the files in it first.");
    fs.rmdirSync(full);
    return;
  }
  if (["theme.json", "layout.html"].includes(relativeOf(theme, full, websiteId))) throw new EditorError("theme.json and layout.html are needed by every theme and cannot be deleted.");
  backup(theme, full, by, "delete", websiteId);
  fs.rmSync(full);
}

/** Upload: an image, font, video or text file into a theme folder. */
export function uploadFile(theme: string, folder: string, name: string, bytes: Buffer, websiteId?: string | null): string {
  checkName(name);
  if (!UPLOAD_EXTENSIONS.includes(extension(name)) && !isEditable(name)) throw new EditorError("This file type is not allowed in a theme.");
  if (bytes.length > MAX_UPLOAD_BYTES) throw new EditorError("Files up to 10 MB can be uploaded.");
  const parent = resolveInTheme(theme, folder, { writable: true, websiteId });
  if (!fs.statSync(parent).isDirectory()) throw new EditorError("Choose a folder.");
  const full = path.join(parent, name);
  if (fs.existsSync(full)) throw new EditorError("A file with this name exists already.");
  if (isEditable(name)) checkContent(name, bytes.toString("utf8"));
  fs.writeFileSync(full, bytes);
  return relativeOf(theme, full, websiteId);
}

/** "Search": lines of text files that contain the words. */
export function searchTheme(theme: string, query: string, websiteId?: string | null): Array<{ path: string; line: number; text: string }> {
  const needle = query.toLowerCase();
  const results: Array<{ path: string; line: number; text: string }> = [];
  const visit = (nodes: TreeNode[]) => {
    for (const node of nodes) {
      if (results.length >= 200) return;
      if (node.type === "directory") visit(node.children ?? []);
      else if (node.editable && (node.size ?? 0) <= MAX_TEXT_BYTES) {
        const lines = fs.readFileSync(resolveInTheme(theme, node.path, { websiteId }), "utf8").split("\n");
        lines.forEach((text, index) => {
          if (results.length < 200 && text.toLowerCase().includes(needle)) results.push({ path: node.path, line: index + 1, text: text.trim().slice(0, 200) });
        });
      }
    }
  };
  if (needle) visit(fileTree(theme, websiteId));
  return results;
}

/** Raw bytes for Download. */
export function readBytes(theme: string, relative: string, websiteId?: string | null): { name: string; bytes: Buffer } {
  const full = resolveInTheme(theme, relative, { websiteId });
  if (!fs.statSync(full).isFile()) throw new EditorError("Choose a file.");
  return { name: path.basename(full), bytes: fs.readFileSync(full) };
}
