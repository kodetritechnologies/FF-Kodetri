"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { AiError } from "@/lib/ai";
import type { Section } from "@/lib/builder/types";
import { authorize } from "@/lib/auth/current";
import { cleanLayout } from "@/lib/builder/validate";
import { PAGE_REVISION_FIELDS } from "@/lib/cms/pages";
import { recordRevision } from "@/lib/cms/revisions";
import { connectDb } from "@/lib/db";
import { resolveActiveTheme, type LoadedTheme } from "@/lib/theme/loader";
import { renderThemeSection } from "@/lib/theme/render";
import { Page } from "@/models/Page";
import { createShared, storeShared } from "@/lib/builder/shared";
import { plainText } from "@/lib/security/sanitize";

const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);

function readLayout(sections: unknown, theme: LoadedTheme | null) {
  // Guard against a huge body before doing any work on it.
  if (JSON.stringify(sections ?? []).length > 2_000_000) return null;
  return cleanLayout(sections, theme);
}

/** "Save Draft": keeps the changes for later; the website still shows the published layout. */
export async function saveDraftAction(pageId: string, sections: unknown): Promise<{ ok: boolean; message: string; savedAt?: string }> {
  const actor = await authorize("Page", "update");
  if (!actor) return { ok: false, message: "You do not have permission to edit pages." };
  if (!isId(String(pageId))) return { ok: false, message: "Page not found" };
  const layout = readLayout(sections, await resolveActiveTheme());
  if (!layout) return { ok: false, message: "This page is too large to save." };
  await connectDb();
  const result = await Page.updateOne({ _id: pageId, deleted_at: null }, { $set: { draft_layout: layout, draft_saved_at: new Date(), draft_saved_by: actor.name } });
  if (result.matchedCount === 0) return { ok: false, message: "Page not found" };
  return { ok: true, message: "Draft saved. The live page has not changed.", savedAt: new Date().toISOString() };
}

/** "Publish": the layout goes live, the draft is cleared and shared sections update on every page. */
export async function publishLayoutAction(pageId: string, sections: unknown): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Page", "update");
  if (!actor) return { ok: false, message: "You do not have permission to edit pages." };
  if (!isId(String(pageId))) return { ok: false, message: "Page not found" };
  const layout = readLayout(sections, await resolveActiveTheme());
  if (!layout) return { ok: false, message: "This page is too large to save." };

  await connectDb();
  const before = await Page.findOne({ _id: pageId, deleted_at: null }).lean();
  if (!before) return { ok: false, message: "Page not found" };

  await Page.updateOne({ _id: pageId }, { $set: { layout, builder: true, draft_layout: null, draft_saved_at: null, draft_saved_by: "" } });
  const sharedChanged = await storeShared(layout, actor.name);
  const after = await Page.findById(pageId).lean();
  await recordRevision({
    modelName: "Page",
    documentId: pageId,
    before,
    after: after ?? {},
    fields: PAGE_REVISION_FIELDS,
    actor: { id: actor.id, name: actor.name },
  });
  await logActivity({
    module: "Page",
    action: "published",
    actorId: actor.id,
    actorName: actor.name,
    targetId: pageId,
    summary: `Page "${before.name}" published from the visual editor${sharedChanged ? ` (${sharedChanged} shared section(s) updated)` : ""}`,
  });

  revalidatePath("/admin/pages", "layout");
  // Shared sections appear on other pages too, so the whole website is refreshed.
  revalidatePath("/", "layout");
  return { ok: true, message: sharedChanged ? `Published! ${sharedChanged} shared section(s) updated on every page that uses them.` : "Published successfully!" };
}

/** Throws the draft away; the editor reloads the published layout. */
export async function discardDraftAction(pageId: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Page", "update");
  if (!actor) return { ok: false, message: "You do not have permission to edit pages." };
  if (!isId(String(pageId))) return { ok: false, message: "Page not found" };
  await connectDb();
  await Page.updateOne({ _id: pageId }, { $set: { draft_layout: null, draft_saved_at: null, draft_saved_by: "" } });
  return { ok: true, message: "Draft discarded." };
}

/** "Save as shared section": the section becomes reusable on other pages. */
export async function createSharedSectionAction(name: string, section: unknown): Promise<{ ok: boolean; message: string; shared?: { id: string; name: string } }> {
  const actor = await authorize("Page", "update");
  if (!actor) return { ok: false, message: "You do not have permission to edit pages." };
  const clean = plainText(String(name ?? "")).slice(0, 100);
  if (!clean) return { ok: false, message: "Enter a name for the shared section." };
  const shared = await createShared(clean, section, actor.name);
  if (!shared) return { ok: false, message: "This section cannot be shared." };
  await logActivity({ module: "Page", action: "shared_section", actorId: actor.id, actorName: actor.name, targetId: shared.id, summary: `Created shared section "${clean}"` });
  return { ok: true, message: `Saved as the shared section "${clean}". Publish the page to keep the link.`, shared };
}

/** HTML of one theme section for the editor canvas, with markers for editing text in place. */
export async function renderThemeSectionAction(
  type: string,
  props: Record<string, unknown>,
): Promise<string> {
  const actor = await authorize("Page", "update");
  const theme = await resolveActiveTheme();
  if (!actor || !theme || typeof type !== "string") return "";
  return renderThemeSection(theme, type, props && typeof props === "object" ? props : {}, {
    now: new Date(),
    editing: true,
  });
}

/** AI Page Designer: one turn of the conversation. Nothing changes until the admin applies it. */
export async function aiDesignAction(
  message: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  current: unknown,
): Promise<{ ok: true; reply: string; sections: Section[] } | { ok: false; message: string }> {
  const actor = await authorize("Page", "update");
  if (!actor) return { ok: false, message: "You do not have permission to edit pages." };
  const text = plainText(String(message ?? "")).trim().slice(0, 2000);
  if (text.length < 3) return { ok: false, message: "Describe the page or section you want." };
  try {
    const { designWithAi } = await import("@/lib/builder/ai-design");
    const result = await designWithAi({
      message: text,
      history: (Array.isArray(history) ? history : []).filter((turn) => turn && (turn.role === "user" || turn.role === "assistant")).map((turn) => ({ role: turn.role, content: plainText(String(turn.content ?? "")) })),
      current: readLayout(current, await resolveActiveTheme()) ?? [],
      adminId: actor.id,
    });
    return { ok: true, ...result };
  } catch (error) {
    if (error instanceof AiError) return { ok: false, message: error.message };
    throw error;
  }
}
