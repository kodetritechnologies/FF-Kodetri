"use server";

import { redirect } from "next/navigation";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { cacheInvalidateTag } from "@/lib/cache";
import { menuLocation } from "@/lib/cms/menu-locations";
import { uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { cleanMenuTree } from "@/lib/cms/menu-clean";
import { Navigation } from "@/models/Navigation";

export async function saveNavigationAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Navigation", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const location = menuLocation(String(formData.get("name") ?? ""));
  if (!location) return { fieldErrors: { name: "Select a navigation." } };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("value") ?? "[]"));
  } catch {
    return { error: "The menu could not be read. Please try again." };
  }
  const tree = cleanMenuTree(raw);
  if (typeof tree === "string") return { error: tree };

  await connectDb();
  if (id && !/^[0-9a-f]{24}$/.test(id)) return { error: "This navigation no longer exists." };
  const existing = id ? await Navigation.findOne({ _id: id, deleted_at: null }) : null;
  if (id && !existing) return { error: "This navigation no longer exists." };

  const doc = existing ?? new Navigation();
  // Moving a menu to another location gives it that location's slug.
  if (!existing || existing.name !== location.id) doc.slug = await uniqueSlug(Navigation, location.id, id || undefined);
  doc.name = location.id;
  doc.view = location.type;
  doc.set("value", tree);
  await doc.save();

  await logActivity({
    module: "Navigation",
    action: existing ? "updated" : "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(doc._id),
    summary: `${existing ? "Updated" : "Created"} navigation "${location.name}"`,
  });
  await cacheInvalidateTag("cms:navigation");
  redirect(`/admin/navigation/${doc._id}/edit?notice=${existing ? "updated" : "created"}`);
}
