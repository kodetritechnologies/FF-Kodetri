"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { saveRegisterFields } from "@/lib/store/register-form";
import { cleanRegisterFields } from "@/lib/store/register-form-def";

/** Customer Register Form: the extra fields asked at customer sign-up, in the order given. */
export async function saveRegisterFormAction(input: unknown): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change settings." };
  const result = cleanRegisterFields(input);
  if ("error" in result) return { ok: false, message: result.error };
  await saveRegisterFields(result.fields);
  await logActivity({ module: "Setting", action: "updated", actorId: actor.id, actorName: actor.name, summary: `Customer register form updated (${result.fields.length} fields)` });
  revalidatePath("/account/register");
  revalidatePath("/account/profile");
  return { ok: true, message: "Saved successfully!" };
}
