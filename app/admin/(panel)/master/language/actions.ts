"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { MasterActionResult } from "@/components/admin/master-ui";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { exactly, fieldErrors, isId } from "@/lib/master/common";
import { syncSiteFromMaster } from "@/lib/master/sync";
import { plainText } from "@/lib/security/sanitize";
import { Language } from "@/models/Language";

const LIST = "/admin/master/language";

/** "EN-us" → "en-US": language part lowercase, region part uppercase. */
function normaliseCode(code: string): string {
  const [language, region] = code.trim().split("-");
  return region !== undefined ? `${language.toLowerCase()}-${region.toUpperCase()}` : language.toLowerCase();
}

const schema = z.object({
  name: z.string().trim().min(1, "Language name is required.").max(100, "Use at most 100 characters"),
  code: z
    .string()
    .trim()
    .min(1, "Language code is required.")
    .transform(normaliseCode)
    .pipe(z.string().regex(/^[a-z]{2,3}(?:-[A-Z]{2,3})?$/, "Invalid code format (e.g., en or en-US)")),
  direction: z.enum(["ltr", "rtl"], { error: "Direction is required." }),
});

export async function saveLanguageAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Language", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const parsed = schema.safeParse({ name: formData.get("name") ?? "", code: formData.get("code") ?? "", direction: formData.get("direction") ?? "" });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error.issues) };
  const data = parsed.data;

  await connectDb();
  const existing = id ? (isId(id) ? await Language.findById(id) : null) : null;
  if (id && !existing) return { error: "This language no longer exists." };
  if (await Language.exists({ code: exactly(data.code), ...(existing ? { _id: { $ne: existing._id } } : {}) })) {
    return { fieldErrors: { code: "This language code is already in use" } };
  }

  const values = { name: plainText(data.name), code: data.code, direction: data.direction, is_active: true };
  let languageId = id;
  if (existing) {
    existing.set(values);
    await existing.save();
  } else {
    const first = !(await Language.exists({}));
    // The first language ever added becomes the website's default.
    const created = await new Language({ ...values, is_default: first }).save();
    languageId = String(created._id);
  }
  await syncSiteFromMaster();

  await logActivity({ module: "Language", action: existing ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: languageId, summary: `Language "${values.name}" ${existing ? "updated" : "created"}` });
  revalidatePath(LIST);
  redirect(existing ? `${LIST}/${languageId}/edit?notice=updated` : `${LIST}?notice=created`);
}

export async function deleteLanguageAction(id: string): Promise<MasterActionResult> {
  const actor = await authorize("Language", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete languages." };
  if (!isId(id)) return { ok: false, message: "Language not found" };

  await connectDb();
  const language = await Language.findById(id).lean();
  if (!language) return { ok: false, message: "Language not found" };
  if (language.is_default) {
    return { ok: false, message: "This is the website's default language. Choose another default in Settings → General first." };
  }

  await Language.deleteOne({ _id: language._id });
  await syncSiteFromMaster();
  await logActivity({ module: "Language", action: "deleted", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Language "${language.name}" deleted` });
  revalidatePath(LIST);
  return { ok: true, message: "Language deleted successfully" };
}
