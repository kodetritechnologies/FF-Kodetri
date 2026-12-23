"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { getMobileSettings, saveMobileSettings } from "@/lib/mobile-app/settings";
import { plainText, richText } from "@/lib/security/sanitize";
import { publicProductFilter } from "@/lib/store/catalog";
import { isStore } from "@/lib/store/site";
import { APP_SCREENS, cleanColors, cleanScreen, screenSlug } from "@/lib/mobile-app/widgets";
import { MobileAppPage } from "@/models/MobileAppPage";
import { Product } from "@/models/Product";

type Result = { ok: boolean; message: string; id?: string; slug?: string };

/**
 * Create / Update in the screen editor. The sections are rebuilt on the server from known
 * widget settings only. The colours are app-wide, so they are saved to App Settings, and only
 * when they changed.
 */
export async function saveScreenAction(input: { id?: string; name: string; slug: string; content: unknown }): Promise<Result> {
  const id = typeof input?.id === "string" && /^[0-9a-f]{24}$/.test(input.id) ? input.id : "";
  const actor = await authorize("MobileApp", id ? "update" : "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const name = plainText(String(input?.name ?? "")).slice(0, 120).trim();
  if (!name) return { ok: false, message: "Please enter the screen name." };
  const builtin = APP_SCREENS.find((screen) => screen.slug === input.slug);
  const slug = builtin ? builtin.slug : screenSlug(String(input?.slug || name));
  if (!slug) return { ok: false, message: "The screen name needs at least one letter or number." };

  await connectDb();
  const store = await isStore();
  const content = cleanScreen(input.content, { store, cleanHtml: richText });
  const clash = await MobileAppPage.findOne({ slug, deleted_at: null, ...(id ? { _id: { $ne: id } } : {}) }).select("_id").lean();
  if (clash) return { ok: false, message: `A screen named "${slug}" already exists. Open it from the screen list instead.`, id: String(clash._id) };

  const settings = await getMobileSettings();
  const colors = cleanColors((input.content as { theme_color?: unknown } | null)?.theme_color, settings.colors);
  const colorsChanged = JSON.stringify(colors) !== JSON.stringify(settings.colors);
  if (colorsChanged) await saveMobileSettings({ colors });

  const stored = { sections: content.sections };
  let savedId = id;
  if (id) {
    const result = await MobileAppPage.updateOne({ _id: id, deleted_at: null }, { $set: { name, slug, builtin: !!builtin, content: stored, updated_by: actor.name } });
    if (!result.matchedCount) return { ok: false, message: "This screen no longer exists." };
  } else {
    const doc = await new MobileAppPage({ name, slug, builtin: !!builtin, content: stored, updated_by: actor.name }).save();
    savedId = String(doc._id);
  }
  await logActivity({ module: "MobileApp", action: id ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: savedId, summary: `Mobile app screen "${name}" ${id ? "updated" : "created"} (${content.sections.length} sections)${colorsChanged ? ", app colours changed" : ""}` });
  revalidatePath("/admin/mobile-app");
  return { ok: true, message: id ? "Mobile app screen updated successfully!" : "Created successfully!", id: savedId, slug };
}

/** The product picker's search: up to 10 published products by name. */
export async function searchProductsAction(query: string): Promise<Array<{ value: string; label: string }>> {
  if (!(await authorize("MobileApp", "view"))) return [];
  await connectDb();
  const pattern = String(query ?? "").trim().slice(0, 60).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rows = await Product.find({ ...publicProductFilter(new Date()), ...(pattern ? { name: { $regex: pattern, $options: "i" } } : {}) }).select("name slug").sort({ name: 1 }).limit(10).lean();
  return rows.map((row) => ({ value: row.slug, label: row.name }));
}
