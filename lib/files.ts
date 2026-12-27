import "server-only";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import sharp from "sharp";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { getWebsiteContext, resolveWebsiteContext } from "@/lib/tenant/context";
import { Blog } from "@/models/Blog";
import { Category } from "@/models/Category";
import { File as FileModel } from "@/models/File";
import { Page } from "@/models/Page";
import { Slider } from "@/models/Slider";
import { removeImageCopies } from "@/lib/media/image-cache";

export type FileKind = "image" | "video" | "audio" | "document";

interface TypeRule {
  ext: string;
  kind: FileKind;
  /** First bytes the file must start with (hex), when the format has a fixed signature. */
  magic?: string[];
}

/**
 * Everything that can be uploaded. SVG and HTML are left out on purpose: they can carry
 * scripts and would run on this site's own address when opened.
 */
const TYPES: Record<string, TypeRule> = {
  "image/jpeg": { ext: "jpg", kind: "image", magic: ["ffd8ff"] },
  "image/png": { ext: "png", kind: "image", magic: ["89504e47"] },
  "image/gif": { ext: "gif", kind: "image", magic: ["47494638"] },
  "image/webp": { ext: "webp", kind: "image", magic: ["52494646"] },
  "image/avif": { ext: "avif", kind: "image" },
  "application/pdf": { ext: "pdf", kind: "document", magic: ["25504446"] },
  "text/plain": { ext: "txt", kind: "document" },
  "text/csv": { ext: "csv", kind: "document" },
  "application/msword": { ext: "doc", kind: "document", magic: ["d0cf11e0"] },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": { ext: "docx", kind: "document", magic: ["504b0304"] },
  "application/vnd.ms-excel": { ext: "xls", kind: "document", magic: ["d0cf11e0"] },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { ext: "xlsx", kind: "document", magic: ["504b0304"] },
  "video/mp4": { ext: "mp4", kind: "video" },
  "video/webm": { ext: "webm", kind: "video", magic: ["1a45dfa3"] },
  "audio/mpeg": { ext: "mp3", kind: "audio" },
  "audio/wav": { ext: "wav", kind: "audio", magic: ["52494646"] },
  "audio/ogg": { ext: "ogg", kind: "audio", magic: ["4f676753"] },
};

export const ALLOWED_MIME_TYPES = Object.keys(TYPES);
export const MAX_FILES_PER_UPLOAD = 11;

/** Largest single file. The env value is capped so one request fits the server's body limit. */
export function maxFileBytes(): number {
  return Math.min(getEnv().MAX_FILE_SIZE, 25 * 1024 * 1024);
}

export function baseUploadRoot(): string {
  return path.resolve(/* turbopackIgnore: true */ getEnv().UPLOAD_DIR);
}

export function uploadRoot(websiteId?: string | null): string {
  const base = baseUploadRoot();
  const id = websiteId ?? getWebsiteContext()?.websiteId ?? null;
  return id ? path.join(base, id) : base;
}

export async function resolveUploadRoot(): Promise<string> {
  const ctx = await resolveWebsiteContext();
  return uploadRoot(ctx?.websiteId ?? null);
}

export async function resolveUploadFile(relativePath: string): Promise<string | null> {
  const ctx = await resolveWebsiteContext();
  if (!ctx) return null;
  const siteRoot = uploadRoot(ctx.websiteId);
  const siteTarget = path.resolve(siteRoot, relativePath);
  if (siteTarget.startsWith(siteRoot + path.sep)) {
    const exists = await fs.stat(siteTarget).then((s) => s.isFile()).catch(() => false);
    if (exists) return siteTarget;
  }
  if (ctx.isDefault) {
    const legacyRoot = baseUploadRoot();
    const legacyTarget = path.resolve(legacyRoot, relativePath);
    if (legacyTarget.startsWith(legacyRoot + path.sep)) {
      const exists = await fs.stat(legacyTarget).then((s) => s.isFile()).catch(() => false);
      if (exists) return legacyTarget;
    }
  }
  return null;
}

export const mediaUrl = (relativePath: string) => `/media/${relativePath}`;

/** "2026/10/13" is a valid upload folder; anything else is not. */
export function isDateFolder(folder: string): boolean {
  const match = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(folder);
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  if (year < 2020 || year > 2100) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function todayFolder(timeZone = "UTC"): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
      .format(new Date())
      .replace(/-/g, "/");
  } catch {
    return new Date().toISOString().slice(0, 10).replace(/-/g, "/");
  }
}

export interface FileItem {
  id: string;
  name: string;
  path: string;
  url: string;
  mime: string;
  kind: FileKind;
  size: number;
  createdAt: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean File document
export function toFileItem(doc: any): FileItem {
  return {
    id: String(doc._id),
    name: doc.original_name,
    path: doc.path,
    url: mediaUrl(doc.path),
    mime: doc.mime,
    kind: doc.kind ?? "image",
    size: doc.size,
    createdAt: new Date(doc.created_at).toISOString(),
  };
}

/** "My Photo (1).JPG" → "my-photo-1". Used as the readable part of the stored file name. */
function safeBaseName(original: string): string {
  const base = path.basename(original).replace(/\.[^.]*$/, "");
  return (
    base
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "file"
  );
}

/** Longest side of a stored image, in pixels. */
const MAX_IMAGE_SIDE = 2400;

/**
 * Checks, converts and stores one uploaded file in a date folder, and records it.
 * Photos are re-encoded as WebP (quality 80), which also strips anything hidden in them.
 * Throws an Error whose message can be shown to the person uploading.
 */
export async function saveUpload(file: File, folder: string, uploadedBy: string | null): Promise<FileItem> {
  const rule = TYPES[file.type];
  if (!rule) throw new Error("Disallowed file type");
  if (!isDateFolder(folder)) throw new Error("Files can only be uploaded to a date folder (YYYY/MM/DD).");
  if (file.size === 0) throw new Error("The file is empty");
  if (file.size > maxFileBytes()) throw new Error(`Larger than ${Math.round(maxFileBytes() / 1024 / 1024)} MB`);

  let bytes: Buffer = Buffer.from(await file.arrayBuffer());
  if (rule.magic && !rule.magic.some((signature) => bytes.subarray(0, signature.length / 2).toString("hex") === signature)) {
    throw new Error("The file content does not match its type");
  }

  let extension = rule.ext;
  let mime = file.type;
  if (rule.kind === "image" && file.type !== "image/gif") {
    try {
      // Large photos are scaled down: nobody shows a 6000px image, and it slows every page using it.
      bytes = await sharp(bytes)
        .rotate()
        .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: "inside", withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
      extension = "webp";
      mime = "image/webp";
    } catch {
      throw new Error("This file is not a valid image");
    }
  }

  const root = await resolveUploadRoot();
  const stored = `${safeBaseName(file.name)}-${crypto.randomBytes(4).toString("hex")}.${extension}`;
  const relativePath = `${folder}/${stored}`;
  const target = path.join(root, relativePath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, bytes);

  await connectDb();
  const record = await new FileModel({
    original_name: path.basename(file.name).replace(/[^\w.\- ()]+/g, "").slice(0, 120) || stored,
    path: relativePath,
    mime,
    kind: rule.kind,
    size: bytes.length,
    uploaded_by: uploadedBy,
  }).save();
  return toFileItem(record.toObject());
}

/**
 * Converts a raw bitmap buffer (PNG/JPG/WebP/AVIF) to WebP and stores it in the website's Media library
 * (reusing an existing identical original_name inside `folder` when already seeded).
 */
export async function saveOptimizedBufferUpload(input: {
  buffer: Buffer;
  originalName: string;
  folder: string;
  uploadedBy: string | null;
  format?: "webp" | "avif";
  quality?: number;
}): Promise<FileItem> {
  const folder = input.folder;
  if (!isDateFolder(folder)) throw new Error("Files can only be stored in a YYYY/MM/DD folder.");
  await connectDb();
  const cleanName = path.basename(input.originalName).replace(/[^\w.\- ()]+/g, "").slice(0, 120) || "image.webp";
  const format = input.format === "avif" ? "avif" : "webp";
  const quality = input.quality ?? 82;
  const existing = await FileModel.findOne({
    original_name: cleanName,
    path: new RegExp(`^${folder.replace(/\//g, "\\/")}\\/.*\\.${format}$`),
  }).lean();
  if (existing) {
    const abs = await resolveUploadFile(existing.path);
    if (abs) return toFileItem(existing);
  }

  const pipeline = sharp(input.buffer, { failOn: "none" })
    .rotate()
    .resize({ width: MAX_IMAGE_SIDE, height: MAX_IMAGE_SIDE, fit: "inside", withoutEnlargement: true });
  const encoded =
    format === "avif"
      ? await pipeline.avif({ quality: Math.max(40, quality - 10), effort: 4 }).toBuffer()
      : await pipeline.webp({ quality }).toBuffer();

  const root = await resolveUploadRoot();
  const stored = `${safeBaseName(cleanName)}-${crypto.randomBytes(4).toString("hex")}.${format}`;
  const relativePath = `${folder}/${stored}`;
  const target = path.join(root, relativePath);
  await fs.mkdir(path.dirname(target), { recursive: true });
  await fs.writeFile(target, encoded);

  const record = await new FileModel({
    original_name: cleanName,
    path: relativePath,
    mime: `image/${format}`,
    kind: "image",
    size: encoded.length,
    uploaded_by: input.uploadedBy,
  }).save();
  return toFileItem(record.toObject());
}

export interface FolderItem {
  name: string;
  path: string;
  count: number;
}

export interface Listing {
  folders: FolderItem[];
  files: FileItem[];
  page: number;
  hasMore: boolean;
  total: number;
}

const PAGE_SIZE = 24;
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A clean folder path ("", "2026", "2026/10", "2026/10/13"), or null when it is not one. */
export function cleanFolder(input: string): string | null {
  const folder = String(input ?? "").replace(/^\/+|\/+$/g, "");
  if (folder === "") return "";
  return /^[\w-]+(\/[\w-]+){0,5}$/.test(folder) ? folder : null;
}

/** Contents of one folder, or — with a search term — matching files from every folder. */
export async function listFolder(folder: string, page: number, search: string): Promise<Listing> {
  await connectDb();
  const term = search.trim().slice(0, 80);
  const skip = (Math.max(1, page) - 1) * PAGE_SIZE;

  if (term.length >= 2) {
    const filter = { $or: [{ original_name: { $regex: escapeRegex(term), $options: "i" } }, { path: { $regex: escapeRegex(term), $options: "i" } }] };
    const [rows, total] = await Promise.all([
      FileModel.find(filter).sort({ created_at: -1 }).skip(skip).limit(PAGE_SIZE).lean(),
      FileModel.countDocuments(filter),
    ]);
    return { folders: [], files: rows.map(toFileItem), page, total, hasMore: skip + rows.length < total };
  }

  const prefix = folder ? `${folder}/` : "";
  const depth = folder ? folder.split("/").length : 0;
  const direct = { path: { $regex: `^${escapeRegex(prefix)}[^/]+$` } };

  const [rows, total, groups] = await Promise.all([
    FileModel.find(direct).sort({ created_at: -1 }).skip(skip).limit(PAGE_SIZE).lean(),
    FileModel.countDocuments(direct),
    // Sub-folders exist only as path parts of files further down.
    page <= 1
      ? FileModel.aggregate<{ _id: string; count: number }>([
          { $match: { path: { $regex: `^${escapeRegex(prefix)}[^/]+/` } } },
          { $project: { segment: { $arrayElemAt: [{ $split: ["$path", "/"] }, depth] } } },
          { $group: { _id: "$segment", count: { $sum: 1 } } },
          { $sort: { _id: -1 } },
          { $limit: 500 },
        ])
      : [],
  ]);

  return {
    folders: groups.map((group) => ({ name: group._id, path: `${prefix}${group._id}`, count: group.count })),
    files: rows.map(toFileItem),
    page,
    total,
    hasMore: skip + rows.length < total,
  };
}

/** Where a file is used, so it is not deleted from under a page that shows it. */
async function usedBy(fileId: string): Promise<string | null> {
  const [page, blog, category, slider] = await Promise.all([
    Page.findOne({ featured_image: fileId }).select("name").lean(),
    Blog.findOne({ featured_image: fileId }).select("name").lean(),
    Category.findOne({ featured_image: fileId }).select("name").lean(),
    Slider.findOne({ "content.image": fileId }).select("name").lean(),
  ]);
  if (page) return `page "${page.name}"`;
  if (blog) return `blog "${blog.name}"`;
  if (category) return `category "${category.name}"`;
  if (slider) return `slider "${slider.name}"`;
  return null;
}

export interface DeleteOutcome {
  deleted: string[];
  failed: Array<{ name: string; reason: string }>;
}

/** Deletes files from disk and from the library. Files that are in use are refused. */
export async function deleteFiles(ids: string[]): Promise<DeleteOutcome> {
  await connectDb();
  const outcome: DeleteOutcome = { deleted: [], failed: [] };
  const ctx = await resolveWebsiteContext();
  const root = uploadRoot(ctx?.websiteId ?? null);
  const legacyRoot = ctx?.isDefault ? baseUploadRoot() : null;

  for (const id of ids) {
    const file = await FileModel.findById(id).lean();
    if (!file) continue;
    const user = await usedBy(id);
    if (user) {
      outcome.failed.push({ name: file.original_name, reason: `Used by ${user}` });
      continue;
    }
    const target = path.join(root, file.path);
    if (!target.startsWith(root + path.sep)) {
      outcome.failed.push({ name: file.original_name, reason: "Invalid path" });
      continue;
    }
    // A file already missing from disk is still removed from the library.
    await fs.rm(target, { force: true });
    if (legacyRoot) {
      const legacyTarget = path.join(legacyRoot, file.path);
      if (legacyTarget.startsWith(legacyRoot + path.sep)) await fs.rm(legacyTarget, { force: true });
    }
    await removeImageCopies(file.path).catch(() => {});
    await FileModel.deleteOne({ _id: id });
    outcome.deleted.push(id);
  }
  return outcome;
}
