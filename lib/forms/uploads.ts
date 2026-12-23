import "server-only";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { dataDir, siteDataDir } from "@/lib/data-dir";
import { resolveWebsiteContext } from "@/lib/tenant/context";

/** Form uploads are private: kept outside public/ per website and served only to signed-in admins. */
export const FORM_UPLOAD_ROOT = dataDir("form-uploads");

export async function resolveFormUploadRoot(): Promise<string> {
  const ctx = await resolveWebsiteContext();
  return ctx ? siteDataDir(ctx.websiteId, "form-uploads") : FORM_UPLOAD_ROOT;
}

/** File types a visitor may upload. Pages, scripts and SVG are never accepted. */
export const FORM_FILE_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
  zip: "application/zip",
  mp4: "video/mp4",
  mp3: "audio/mpeg",
};

export const MAX_FORM_FILE_BYTES = 10 * 1024 * 1024;

export interface StoredFile {
  name: string;
  path: string;
  size: number;
  type: string;
}

const extensionOf = (name: string) => name.toLowerCase().split(".").pop() ?? "";

/** True when the file matches the field's "Accept File Types" (empty: any allowed type). */
export function acceptsFile(accept: string, file: File): boolean {
  const extension = extensionOf(file.name);
  if (!FORM_FILE_TYPES[extension]) return false;
  const rules = accept
    .split(",")
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean);
  if (rules.length === 0) return true;
  const mime = FORM_FILE_TYPES[extension];
  return rules.some((rule) =>
    rule.startsWith(".")
      ? rule === `.${extension}`
      : rule.endsWith("/*")
        ? mime.startsWith(rule.slice(0, -1))
        : rule === mime,
  );
}

export async function storeFormFile(file: File): Promise<StoredFile> {
  const now = new Date();
  const folder = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const extension = extensionOf(file.name);
  const base =
    file.name
      .slice(0, -extension.length - 1)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "file";
  const name = `${crypto.randomBytes(8).toString("hex")}-${base}.${extension}`;
  const root = await resolveFormUploadRoot();
  const target = path.join(root, folder, name);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, Buffer.from(await file.arrayBuffer()));
  return {
    name: file.name.slice(0, 200),
    path: `${folder}/${name}`,
    size: file.size,
    type: FORM_FILE_TYPES[extension],
  };
}
