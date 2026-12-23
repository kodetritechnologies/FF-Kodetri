"use server";

import { getCurrentAdmin } from "@/lib/auth/current";
import { createLogger } from "@/lib/logger";
import { saveImage } from "@/lib/uploads";

const logger = createLogger("upload");

export interface UploadResult {
  ok: boolean;
  error?: string;
  file?: { id: string; url: string; name: string; size: number };
}

/** Stores one image picked in an admin form. Any signed-in admin may upload. */
export async function uploadImageAction(formData: FormData): Promise<UploadResult> {
  const admin = await getCurrentAdmin();
  if (!admin) return { ok: false, error: "Your session has ended. Please sign in again." };

  const file = formData.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file was received." };

  try {
    const saved = await saveImage(file, admin.id);
    return { ok: true, file: { id: saved.id, url: saved.url, name: saved.name, size: saved.size } };
  } catch (error) {
    const message = (error as Error).message;
    // saveImage throws plain-language messages for bad files; anything else is ours to log.
    if (/image|file|MB/i.test(message)) return { ok: false, error: message };
    logger.error("Image upload failed", error);
    return { ok: false, error: "The image could not be saved. Please try again." };
  }
}
