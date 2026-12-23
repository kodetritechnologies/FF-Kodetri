"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { getRedirectRules } from "@/lib/redirects";
import { NotFoundHit } from "@/models/NotFoundHit";
import { saveRedirectsAction } from "../actions";

/** 404 Monitor → Create Redirect: adds a rule to URL Redirects and clears the address from the list. */
export async function redirectNotFoundAction(path: string, target: string, type: "301" | "302"): Promise<{ ok: boolean; message: string }> {
  if (!(await authorize("Setting", "update"))) return { ok: false, message: "You do not have permission to change settings." };
  const rules = await getRedirectRules();
  const result = await saveRedirectsAction([...rules, { current_url: String(path), redirect_url: String(target).trim(), redirect_type: type === "302" ? "302" : "301" }]);
  if (!result.ok) {
    const message = result.errors ? Object.values(result.errors)[0] : result.message;
    return { ok: false, message: message ?? result.message };
  }
  await connectDb();
  await NotFoundHit.deleteOne({ path: String(path) });
  revalidatePath("/admin/setting/not-found");
  return { ok: true, message: `Redirect saved: ${path} → ${target}` };
}

export async function clearNotFoundAction(paths: string[] | "all"): Promise<{ ok: boolean; message: string }> {
  if (!(await authorize("Setting", "update"))) return { ok: false, message: "You do not have permission to change settings." };
  await connectDb();
  await NotFoundHit.deleteMany(paths === "all" ? {} : { path: { $in: (Array.isArray(paths) ? paths : []).map(String).slice(0, 200) } });
  revalidatePath("/admin/setting/not-found");
  return { ok: true, message: paths === "all" ? "The list is empty now." : "Removed from the list." };
}
