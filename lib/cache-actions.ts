"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { cacheClearAll } from "@/lib/cache";
import { createLogger } from "@/lib/logger";

const logger = createLogger("cache");

/** Header / SEO Health "Clear Cache": every website page is built fresh on its next visit. */
export async function clearCacheAction(): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  try {
    await cacheClearAll();
    revalidatePath("/", "layout");
    await logActivity({ module: "Setting", action: "cleared", actorId: actor.id, actorName: actor.name, summary: "Cleared the website cache" });
    return { ok: true, message: "Cache cleared successfully!" };
  } catch (error) {
    logger.error("Clearing the cache failed", error);
    return { ok: false, message: "Failed to clear cache." };
  }
}
