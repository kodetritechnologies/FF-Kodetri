"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { chooseTheme, importThemeSample } from "@/lib/theme/choice";
import { themeMetaMap } from "@/lib/theme/categories";
import { saveThemeGlobals } from "@/lib/theme/globals";
import {
  activeThemeId,
  installedThemes,
  isStarterTheme,
  loadTheme,
  resolveActiveTheme,
} from "@/lib/theme/loader";
import { deleteUploadedSiteTheme } from "@/lib/theme/upload";
import { cleanThemeProps } from "@/lib/theme/values";

/** Saves the header, footer and other site-wide values of the active theme. */
export async function saveThemeGlobalsAction(
  values: unknown,
): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change these settings." };
  const theme = await resolveActiveTheme();
  if (!theme) return { ok: false, message: "No theme is active." };
  if (JSON.stringify(values ?? {}).length > 500_000)
    return { ok: false, message: "This is too much content to save." };

  const input =
    values && typeof values === "object" && !Array.isArray(values)
      ? (values as Record<string, unknown>)
      : {};
  await saveThemeGlobals(theme.info.id, cleanThemeProps(theme.globalFields, input));
  await logActivity({
    module: "Setting",
    action: "updated",
    actorId: actor.id,
    actorName: actor.name,
    summary: `Theme settings of "${theme.info.name}" updated`,
  });
  revalidatePath("/", "layout");
  return { ok: true, message: "Saved successfully!" };
}

type Result = { ok: boolean; message: string };

/** Theme Setting → "Activate" ("" = "Use built-in design"). Pages, menus and settings stay as they are. */
export async function activateThemeAction(theme: unknown): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change the theme." };
  const id = typeof theme === "string" ? theme : "";
  if (id && !installedThemes(actor.websiteId, actor.adminDirId).includes(id)) {
    return { ok: false, message: "This theme is not installed." };
  }
  if (id) {
    const approval = (await themeMetaMap()).get(id)?.approvalStatus;
    if (approval && approval !== "approved") {
      return {
        ok: false,
        message:
          approval === "rejected"
            ? "This theme was rejected by Super Admin."
            : "This theme is awaiting Super Admin approval before activation.",
      };
    }
  }
  const name = id ? (loadTheme(id, actor.websiteId, actor.adminDirId)?.info.name ?? id) : "the built-in design";
  try {
    await chooseTheme(id);
  } catch (error) {
    return { ok: false, message: (error as Error).message || "The theme could not be changed." };
  }
  await logActivity({ module: "Setting", action: "updated", actorId: actor.id, actorName: actor.name, summary: id ? `Theme "${name}" activated` : "Built-in design activated (no theme)" });
  revalidatePath("/", "layout");
  return { ok: true, message: id ? `"${name}" is now the website's theme.` : "The website now uses the built-in design." };
}

/** Theme Setting → "Import sample content": the theme's sample pages and menus. Nothing is replaced. */
export async function importThemeSampleAction(theme: unknown): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor || !can(actor.access, "Page", "create") || !can(actor.access, "Navigation", "create"))
    return { ok: false, message: "You need permission to change settings and to create pages and menus." };
  const id = typeof theme === "string" ? theme : "";
  if (!installedThemes(actor.websiteId, actor.adminDirId).includes(id)) {
    return { ok: false, message: "This theme is not installed." };
  }
  const approval = (await themeMetaMap()).get(id)?.approvalStatus;
  if (approval && approval !== "approved") {
    return {
      ok: false,
      message:
        approval === "rejected"
          ? "This theme was rejected by Super Admin."
          : "This theme is awaiting Super Admin approval.",
    };
  }
  let result;
  try {
    result = await importThemeSample(id);
  } catch (error) {
    return { ok: false, message: (error as Error).message || "The sample content could not be imported." };
  }
  const name = loadTheme(id, actor.websiteId, actor.adminDirId)?.info.name ?? id;
  const made = `${result.pages} page${result.pages === 1 ? "" : "s"} and ${result.menus} menu${result.menus === 1 ? "" : "s"}`;
  await logActivity({ module: "Setting", action: "created", actorId: actor.id, actorName: actor.name, summary: `Sample content of theme "${name}" imported: ${made}`, meta: { skipped: result.skipped } });
  revalidatePath("/", "layout");
  const skipped = result.skipped.length ? ` Already there, left as they are: ${result.skipped.join(", ")}.` : "";
  return { ok: true, message: result.pages + result.menus > 0 ? `Imported ${made}.${skipped}` : `Nothing new to import.${skipped}` };
}

/** Deletes a per-website uploaded/customized theme folder. Switches to built-in if active and no starter remains. */
export async function deleteThemeAction(theme: unknown): Promise<Result> {
  const actor = await authorize("Setting", "update");
  if (!actor) return { ok: false, message: "You do not have permission to delete themes." };
  const id = typeof theme === "string" ? theme.trim() : "";
  if (!id) return { ok: false, message: "Invalid theme." };

  const wasActive = activeThemeId(actor.websiteId, null, actor.adminDirId) === id;
  const removed = deleteUploadedSiteTheme(id, actor.websiteId, actor.adminDirId);
  if (!removed) return { ok: false, message: "Built-in starter themes cannot be deleted." };

  if (wasActive && !isStarterTheme(id)) {
    await chooseTheme("").catch(() => {});
  }
  await logActivity({
    module: "Setting",
    action: "deleted",
    actorId: actor.id,
    actorName: actor.name,
    summary: `Removed uploaded theme "${id}"`,
  });
  revalidatePath("/", "layout");
  revalidatePath("/admin/theme");
  revalidatePath("/admin/code-editor");
  revalidatePath("/admin/register");
  revalidatePath("/super-admin/themes");
  return { ok: true, message: `Removed "${id}".` };
}
