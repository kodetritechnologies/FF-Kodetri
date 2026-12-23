import "server-only";
import { isDateFolder, mediaUrl, saveUpload, todayFolder, uploadRoot } from "@/lib/files";

export { mediaUrl, uploadRoot };

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export interface SavedImage {
  id: string;
  url: string;
  path: string;
  name: string;
  size: number;
}

/**
 * Stores an image picked directly in a form (for example a slide) in today's folder of the
 * file library. Throws an Error with a readable message.
 */
export async function saveImage(file: File, uploadedBy: string | null): Promise<SavedImage> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("Only JPG, PNG, WEBP and GIF images can be uploaded.");
  if (file.size > MAX_IMAGE_BYTES) throw new Error("The image is larger than 5 MB.");
  if (file.size === 0) throw new Error("The file is empty.");

  const folder = todayFolder();
  if (!isDateFolder(folder)) throw new Error("The image could not be saved.");
  try {
    const saved = await saveUpload(file, folder, uploadedBy);
    return { id: saved.id, url: saved.url, path: saved.path, name: saved.name, size: saved.size };
  } catch {
    throw new Error("This file is not a valid image.");
  }
}
