"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { saveMobileSettings } from "@/lib/mobile-app/settings";
import { MOBILE_THEMES, sampleScreens } from "@/lib/mobile-app/themes";
import { isStore } from "@/lib/store/site";
import { MobileAppPage } from "@/models/MobileAppPage";

/**
 * Activates a mobile theme: its colours, and (when asked) sample screens for the screens that
 * do not exist yet. Nothing is ever deleted or overwritten.
 */
export async function activateThemeAction(slug: string, addSamples: boolean): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("MobileApp", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change the app theme." };
  const theme = MOBILE_THEMES.find((item) => item.slug === slug);
  if (!theme) return { ok: false, message: "Theme not found." };
  await saveMobileSettings({ active_theme: theme.slug, colors: theme.colors });
  let added = 0;
  if (addSamples) {
    await connectDb();
    for (const screen of sampleScreens(await isStore())) {
      if (await MobileAppPage.exists({ slug: screen.slug, deleted_at: null })) continue;
      await new MobileAppPage({ name: screen.name, slug: screen.slug, builtin: true, content: { sections: screen.sections }, updated_by: actor.name }).save();
      added++;
    }
  }
  await logActivity({ module: "MobileApp", action: "updated", actorId: actor.id, actorName: actor.name, summary: `Mobile theme "${theme.name}" activated${added ? `, ${added} sample screen(s) added` : ""}` });
  revalidatePath("/admin/mobile-app", "layout");
  return { ok: true, message: `Theme activated successfully.${added ? ` Added ${added} sample screen(s).` : ""}` };
}
