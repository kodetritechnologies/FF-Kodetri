"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { clearImageCache } from "@/lib/media/image-cache";
import { savePerformanceSettings, type PerformanceSettings } from "@/lib/performance";

type Result = { ok: boolean; message: string };

/** Settings → Performance → Save. */
export async function savePerformanceAction(input: PerformanceSettings): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const quality = Math.round(Number(input?.quality));
  if (!Number.isFinite(quality) || quality < 40 || quality > 95) return { ok: false, message: "Image quality must be between 40 and 95." };
  const value: PerformanceSettings = {
    resize_images: input.resize_images === true,
    avif: input.avif === true,
    quality,
    minify_assets: input.minify_assets === true,
    minify_custom_css: input.minify_custom_css === true,
  };
  await savePerformanceSettings(value);
  await logActivity({ module: "Setting", action: "updated", actorId: actor.id, actorName: actor.name, summary: `Performance settings saved (resize ${value.resize_images ? "on" : "off"}, AVIF ${value.avif ? "on" : "off"}, quality ${quality}, minify ${value.minify_assets ? "on" : "off"})` });
  revalidatePath("/admin/setting/performance");
  return { ok: true, message: "Performance settings saved!" };
}

/** "Clear image cache": resized copies are made again when they are next asked for. */
export async function clearImageCacheAction(): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  await clearImageCache();
  await logActivity({ module: "Setting", action: "updated", actorId: actor.id, actorName: actor.name, summary: "Cleared the resized image cache" });
  revalidatePath("/admin/setting/performance");
  return { ok: true, message: "Image cache cleared." };
}
