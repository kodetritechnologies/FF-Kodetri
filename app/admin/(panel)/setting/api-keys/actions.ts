"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { createApiKey, deleteApiKey } from "@/lib/api-v1/keys";
import { authorize } from "@/lib/auth/current";
import { dayIn } from "@/lib/analytics/stats";
import { zonedTime } from "@/lib/marketing/schedule";
import { plainText } from "@/lib/security/sanitize";
import { getSite } from "@/lib/site";

type Result = { ok: boolean; message: string; key?: string; errors?: Record<string, string> };

/** "Generate Key": the new key comes back once, to be copied. */
export async function createApiKeyAction(input: { name: string; expires: string }): Promise<Result> {
  const actor = await authorize("ApiKey", "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const name = plainText(String(input?.name ?? "")).trim();
  const errors: Record<string, string> = {};
  if (name.length < 2) errors.name = "Key Name must have at least 2 characters.";
  else if (name.length > 20) errors.name = "Key Name can have up to 20 characters.";
  const expires = String(input?.expires ?? "").trim();
  let expiresAt: Date | null = null;
  if (expires) {
    const timezone = (await getSite())?.timezone ?? "UTC";
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expires)) errors.expires = "Choose a valid date.";
    else if (expires <= dayIn(new Date(), timezone)) errors.expires = "The expiration date must be after today.";
    // The key works until the end of that day, in the website's time zone.
    else expiresAt = new Date(zonedTime(expires, "23:59", timezone).getTime() + 59_999);
  }
  if (Object.keys(errors).length) return { ok: false, message: Object.values(errors).join("\n"), errors };
  const created = await createApiKey({ name, expiresAt, actor: { id: actor.id, name: actor.name } });
  await logActivity({ module: "ApiKey", action: "created", actorId: actor.id, actorName: actor.name, targetId: created.id, summary: `Created API key "${name}"` });
  revalidatePath("/admin/setting/api-keys");
  return { ok: true, message: "API key created successfully!", key: created.key };
}

/** "Permanent Delete": apps using the key lose access at once. */
export async function deleteApiKeyAction(id: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("ApiKey", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!/^[0-9a-f]{24}$/.test(String(id))) return { ok: false, message: "API Key not found or already deleted" };
  const removed = await deleteApiKey(id);
  if (!removed) return { ok: false, message: "API Key not found or already deleted" };
  await logActivity({ module: "ApiKey", action: "deleted", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Deleted API key "${removed.name}"` });
  revalidatePath("/admin/setting/api-keys");
  return { ok: true, message: "API Key permanently deleted successfully!" };
}
