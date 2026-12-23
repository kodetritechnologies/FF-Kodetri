import "server-only";
import { getCurrentAdmin } from "@/lib/auth/current";
import { expandShared } from "@/lib/builder/shared";
import type { Section } from "@/lib/builder/types";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { Page } from "@/models/Page";

/**
 * ?preview=draft on a page address: the visual editor's draft (or the published layout when
 * there is none), also for pages that are not published yet. Only for admins who may edit pages.
 */
export async function previewLayout(target: { slug: string } | { home: true }): Promise<{ name: string; sections: Section[]; isDraft: boolean } | null> {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "Page", "update")) return null;
  await connectDb();
  const page = await Page.findOne({ deleted_at: null, ...("home" in target ? { is_homepage: true } : { slug: target.slug.toLowerCase() }) }).lean();
  if (!page || (!page.builder && !Array.isArray(page.draft_layout))) return null;
  if (Array.isArray(page.draft_layout)) return { name: page.name, sections: page.draft_layout as Section[], isDraft: true };
  return { name: page.name, sections: await expandShared((page.layout ?? []) as Section[]), isDraft: false };
}
