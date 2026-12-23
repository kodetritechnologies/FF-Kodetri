import "server-only";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { distinctValues } from "@/lib/master/common";
import { ThemeCategory } from "@/models/ThemeCategory";
import { ThemeMeta, type ThemeApprovalStatus } from "@/models/ThemeMeta";

export type { ThemeApprovalStatus };

export const DEFAULT_PLATFORM_CATEGORY_TYPES = ["theme", "website", "industry", "module"];

export interface ThemeCategoryRef {
  id: string;
  name: string;
  slug: string;
}

export interface ThemeCategorySummary extends ThemeCategoryRef {
  type: string;
  parent: string | null;
  description: string;
  sortOrder: number;
  isActive: boolean;
  themeIds: string[];
}

export function slugifyThemeCategory(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export async function uniqueThemeCategorySlug(baseRaw: string, excludeId?: string): Promise<string> {
  await connectDb();
  const base = slugifyThemeCategory(baseRaw) || "category";
  for (let i = 0; i < 1000; i++) {
    const candidate = i === 0 ? base : `${base.slice(0, 110)}-${i + 1}`;
    const taken = await ThemeCategory.exists({
      slug: candidate,
      ...(excludeId && Types.ObjectId.isValid(excludeId) ? { _id: { $ne: excludeId } } : {}),
    });
    if (!taken) return candidate;
  }
  return `${base.slice(0, 100)}-${Date.now().toString(36)}`;
}

export async function distinctPlatformCategoryTypes(): Promise<string[]> {
  await connectDb();
  return distinctValues(ThemeCategory, "type", DEFAULT_PLATFORM_CATEGORY_TYPES);
}

/** Returns platform categories sorted by `sort_order` then `name`, with optional `type` and `activeOnly` filters. */
export async function listThemeCategories(options?: {
  activeOnly?: boolean;
  type?: string | null;
}): Promise<ThemeCategorySummary[]> {
  await connectDb();
  const clauses: Record<string, unknown>[] = [];
  if (options?.activeOnly) clauses.push({ is_active: true });
  if (options?.type) {
    const cleanType = options.type.trim().toLowerCase();
    if (cleanType === "theme") {
      clauses.push({ $or: [{ type: "theme" }, { type: { $exists: false } }, { type: "" }] });
    } else {
      clauses.push({ type: cleanType });
    }
  }
  const filter = clauses.length === 0 ? {} : clauses.length === 1 ? clauses[0] : { $and: clauses };

  const [cats, metas] = await Promise.all([
    ThemeCategory.find(filter).sort({ sort_order: 1, name: 1 }).lean(),
    ThemeMeta.find({}).select("theme_id category_ids").lean(),
  ]);

  const themesByCat = new Map<string, string[]>();
  for (const meta of metas) {
    for (const cid of meta.category_ids ?? []) {
      const key = String(cid);
      const list = themesByCat.get(key) ?? [];
      list.push(meta.theme_id);
      themesByCat.set(key, list);
    }
  }

  return cats.map((cat) => {
    const id = String(cat._id);
    const rawType = (cat as unknown as { type?: string }).type;
    const rawParent = (cat as unknown as { parent?: unknown }).parent;
    return {
      id,
      name: cat.name,
      slug: cat.slug,
      type: rawType || "theme",
      parent: rawParent ? String(rawParent) : null,
      description: cat.description ?? "",
      sortOrder: cat.sort_order ?? 0,
      isActive: Boolean(cat.is_active),
      themeIds: (themesByCat.get(id) ?? []).sort(),
    };
  });
}

export interface ThemeMetaDetails {
  categories: ThemeCategoryRef[];
  approvalStatus: ThemeApprovalStatus;
  uploadedByEmail: string;
  uploadedByWebsiteId: string | null;
  rejectionReason: string;
}

/** Returns per-`theme_id` category references + Super Admin approval status. */
export async function themeMetaMap(options?: {
  activeOnlyCategories?: boolean;
}): Promise<Map<string, ThemeMetaDetails>> {
  const cats = await listThemeCategories({
    activeOnly: options?.activeOnlyCategories,
    type: "theme",
  });
  const catMap = new Map<string, ThemeCategoryRef>();
  for (const cat of cats) {
    catMap.set(cat.id, { id: cat.id, name: cat.name, slug: cat.slug });
  }

  await connectDb();
  const metas = await ThemeMeta.find({})
    .select("theme_id category_ids approval_status uploaded_by_admin_email uploaded_by_website_id rejection_reason")
    .lean();

  const out = new Map<string, ThemeMetaDetails>();
  for (const meta of metas) {
    const rawStatus = (meta as unknown as { approval_status?: string }).approval_status;
    const approvalStatus: ThemeApprovalStatus =
      rawStatus === "pending" || rawStatus === "rejected" ? rawStatus : "approved";
    const rawSiteId = (meta as unknown as { uploaded_by_website_id?: unknown }).uploaded_by_website_id;
    out.set(meta.theme_id, {
      categories: (meta.category_ids ?? [])
        .map((cid) => catMap.get(String(cid)))
        .filter((item): item is ThemeCategoryRef => Boolean(item)),
      approvalStatus,
      uploadedByEmail: (meta as unknown as { uploaded_by_admin_email?: string }).uploaded_by_admin_email ?? "",
      uploadedByWebsiteId: rawSiteId ? String(rawSiteId) : null,
      rejectionReason: (meta as unknown as { rejection_reason?: string }).rejection_reason ?? "",
    });
  }
  return out;
}

/** Maps each `theme_id` to its assigned `"theme"` categories. */
export async function themeCategoriesByThemeId(options?: {
  activeOnly?: boolean;
}): Promise<Map<string, ThemeCategoryRef[]>> {
  const details = await themeMetaMap({ activeOnlyCategories: options?.activeOnly });
  const out = new Map<string, ThemeCategoryRef[]>();
  for (const [themeId, entry] of details.entries()) {
    if (entry.categories.length > 0) out.set(themeId, entry.categories);
  }
  return out;
}

/** Filters raw IDs to existing `type: "theme"` categories. */
export async function resolveValidThemeCategoryIds(rawIds: string[]): Promise<string[]> {
  await connectDb();
  const validIds = [...new Set(rawIds.map((id) => id.trim()).filter((id) => Types.ObjectId.isValid(id)))];
  if (validIds.length === 0) return [];
  const rows = await ThemeCategory.find({
    _id: { $in: validIds },
    $or: [{ type: "theme" }, { type: { $exists: false } }, { type: "" }],
  })
    .select("_id")
    .lean();
  return rows.map((r) => String(r._id));
}

/** Replaces the categories (and optional approval metadata) assigned to a single theme ID. */
export async function assignCategoriesToTheme(
  themeId: string,
  categoryIds: string[],
  options?: {
    approvalStatus?: ThemeApprovalStatus;
    uploadedByWebsiteId?: string | null;
    uploadedByAdminEmail?: string;
    approvedBy?: string;
  },
): Promise<void> {
  const cleanTheme = themeId.trim();
  if (!cleanTheme || !/^[a-z0-9][a-z0-9_-]{0,62}$/i.test(cleanTheme)) return;

  await connectDb();
  const validIds = [...new Set(categoryIds.filter((id) => Types.ObjectId.isValid(id)))];
  const existing = validIds.length
    ? await ThemeCategory.find({ _id: { $in: validIds } }).select("_id").lean()
    : [];
  const objectIds = existing.map((c) => c._id);

  const setPatch: Record<string, unknown> = { category_ids: objectIds };
  if (options?.approvalStatus) {
    setPatch.approval_status = options.approvalStatus;
    if (options.approvalStatus === "approved") {
      setPatch.approved_by = options.approvedBy ?? "";
      setPatch.approved_at = new Date();
      setPatch.rejection_reason = "";
    } else if (options.approvalStatus === "pending") {
      setPatch.approved_by = "";
      setPatch.approved_at = null;
      setPatch.rejection_reason = "";
    }
  }
  if (options?.uploadedByWebsiteId && Types.ObjectId.isValid(options.uploadedByWebsiteId)) {
    setPatch.uploaded_by_website_id = new Types.ObjectId(options.uploadedByWebsiteId);
  }
  if (options?.uploadedByAdminEmail !== undefined) {
    setPatch.uploaded_by_admin_email = options.uploadedByAdminEmail;
  }

  await ThemeMeta.updateOne({ theme_id: cleanTheme }, { $set: setPatch }, { upsert: true });
}

/** Updates Super Admin approval status (`pending`, `approved`, `rejected`) for a catalog theme. */
export async function setThemeApprovalStatus(
  themeId: string,
  status: ThemeApprovalStatus,
  options?: { approvedBy?: string; rejectionReason?: string },
): Promise<void> {
  const cleanTheme = themeId.trim();
  if (!cleanTheme || !/^[a-z0-9][a-z0-9_-]{0,62}$/i.test(cleanTheme)) return;
  await connectDb();
  const setPatch: Record<string, unknown> = { approval_status: status };
  if (status === "approved") {
    setPatch.approved_by = options?.approvedBy ?? "";
    setPatch.approved_at = new Date();
    setPatch.rejection_reason = "";
  } else if (status === "rejected") {
    setPatch.approved_by = options?.approvedBy ?? "";
    setPatch.approved_at = new Date();
    setPatch.rejection_reason = (options?.rejectionReason ?? "").trim().slice(0, 300);
  } else {
    setPatch.approved_by = "";
    setPatch.approved_at = null;
    setPatch.rejection_reason = "";
  }
  await ThemeMeta.updateOne({ theme_id: cleanTheme }, { $set: setPatch }, { upsert: true });
}

/** Sets which themes belong to one category without altering unrelated category assignments. */
export async function setThemesForCategory(categoryId: string, themeIds: string[]): Promise<void> {
  if (!Types.ObjectId.isValid(categoryId)) return;
  await connectDb();
  const oid = new Types.ObjectId(categoryId);
  const cleanThemes = [
    ...new Set(
      themeIds
        .map((id) => id.trim())
        .filter((id) => /^[a-z0-9][a-z0-9_-]{0,62}$/i.test(id)),
    ),
  ];

  await ThemeMeta.updateMany(
    cleanThemes.length ? { theme_id: { $nin: cleanThemes } } : {},
    { $pull: { category_ids: oid } },
  );

  for (const tid of cleanThemes) {
    await ThemeMeta.updateOne(
      { theme_id: tid },
      { $addToSet: { category_ids: oid } },
      { upsert: true },
    );
  }
}
