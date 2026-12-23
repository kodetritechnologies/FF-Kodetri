"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { saveChannelMatrix } from "@/lib/notifications/settings";

/** Settings → Notification Settings → Save. */
export async function saveNotificationChannelsAction(matrix: unknown): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const saved = await saveChannelMatrix(matrix);
  const off = Object.values(saved).reduce((sum, row) => sum + Object.values(row).filter((value) => !value).length, 0);
  await logActivity({ module: "Setting", action: "updated", actorId: actor.id, actorName: actor.name, summary: `Notification Settings saved (${off} channel(s) switched off)` });
  revalidatePath("/admin/setting/notifications");
  return { ok: true, message: "Notification settings saved!" };
}
