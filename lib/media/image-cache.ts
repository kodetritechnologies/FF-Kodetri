import "server-only";
import fs from "fs/promises";
import path from "path";
import sharp from "sharp";
import { dataDir, siteDataDir } from "@/lib/data-dir";
import { resolveWebsiteContext } from "@/lib/tenant/context";

export const IMAGE_CACHE_DIR = dataDir("image-cache");

async function imageCacheRoot(): Promise<string> {
  const ctx = await resolveWebsiteContext();
  return ctx ? siteDataDir(ctx.websiteId, "image-cache") : IMAGE_CACHE_DIR;
}

export type ImageFormat = "avif" | "webp" | "jpeg" | "png";
export const FORMAT_TYPES: Record<ImageFormat, string> = { avif: "image/avif", webp: "image/webp", jpeg: "image/jpeg", png: "image/png" };

const working = new Map<string, Promise<string>>();

/** The file of one resized copy, made now when it is missing or out of date. */
export async function resizedImage(relativePath: string, source: string, width: number, format: ImageFormat, quality: number): Promise<string> {
  const root = await imageCacheRoot();
  const target = path.join(root, relativePath, `w${width}-q${quality}.${format}`);
  if (!target.startsWith(root + path.sep)) throw new Error("bad path");
  const [made, original] = await Promise.all([fs.stat(target).catch(() => null), fs.stat(source)]);
  if (made && made.mtimeMs >= original.mtimeMs) return target;
  const running = working.get(target);
  if (running) return running;
  const job = (async () => {
    const image = sharp(source, { failOn: "none" }).rotate().resize({ width, withoutEnlargement: true });
    const bytes =
      format === "avif"
        ? await image.avif({ quality: Math.max(30, quality - 15), effort: 4 }).toBuffer()
        : format === "webp"
          ? await image.webp({ quality }).toBuffer()
          : format === "jpeg"
            ? await image.jpeg({ quality, mozjpeg: true }).toBuffer()
            : await image.png({ compressionLevel: 8 }).toBuffer();
    await fs.mkdir(path.dirname(target), { recursive: true });
    const temp = `${target}.${process.pid}.${Date.now()}.tmp`;
    await fs.writeFile(temp, bytes);
    await fs.rename(temp, target);
    return target;
  })().finally(() => working.delete(target));
  working.set(target, job);
  return job;
}

/** Files and bytes in the cache, for Settings → Performance. */
export async function imageCacheSize(): Promise<{ files: number; bytes: number }> {
  const root = await imageCacheRoot();
  let files = 0;
  let bytes = 0;
  const walk = async (folder: string) => {
    const entries = await fs.readdir(folder, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) {
        files++;
        bytes += (await fs.stat(full).catch(() => ({ size: 0 }))).size;
      }
    }
  };
  await walk(root);
  return { files, bytes };
}

/** "Clear image cache": every copy is made again when it is next asked for. */
export async function clearImageCache(): Promise<void> {
  const root = await imageCacheRoot();
  await fs.rm(root, { recursive: true, force: true });
}

/** Removes the copies of one photo (when it is deleted from the file manager). */
export async function removeImageCopies(relativePath: string): Promise<void> {
  const root = await imageCacheRoot();
  const folder = path.join(root, relativePath);
  if (!folder.startsWith(root + path.sep)) return;
  await fs.rm(folder, { recursive: true, force: true });
}
