"use server";

import { revalidatePath } from "next/cache";
import { getCurrentAdmin } from "@/lib/auth/current";
import { markRead } from "@/lib/notifications/inbox";

/** Marks bell entries read for the signed-in admin ("all" for every one they can see). */
export async function markNotificationsReadAction(ids: string[] | "all"): Promise<{ ok: boolean; message: string }> {
  const admin = await getCurrentAdmin();
  if (!admin) return { ok: false, message: "Please sign in again." };
  await markRead(admin, ids === "all" ? "all" : (Array.isArray(ids) ? ids : []).map(String).slice(0, 200));
  revalidatePath("/admin/notifications");
  return { ok: true, message: ids === "all" ? "All notifications marked as read" : "Notification marked as read" };
}
