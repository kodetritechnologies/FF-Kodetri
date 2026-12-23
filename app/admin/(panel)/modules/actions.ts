"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { toSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { cleanModuleLayout } from "@/lib/modules/clean";
import { MODULE_CATEGORIES, MODULE_TYPES, isSlugSource, mergeListColumns, type ListColumn } from "@/lib/modules/fields";
import { plainText } from "@/lib/security/sanitize";
import { randomToken } from "@/lib/security/crypto";
import { ModuleDef } from "@/models/ModuleDef";

type SaveResult = { ok: boolean; message: string; id?: string; errors?: Record<string, string> };

const isRow = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Addresses the website and the admin already use; a module slug cannot take them. */
const RESERVED_SLUGS = [
  "admin",
  "api",
  "blog",
  "blogs",
  "category",
  "tag",
  "faq",
  "media",
  "site",
  "theme",
  "install",
  "robots-txt",
  "sitemap",
  "login",
  "search",
];

/** Creates or updates a module definition. */
export async function saveModuleAction(input: unknown): Promise<SaveResult> {
  if (!isRow(input)) return { ok: false, message: "Nothing to save." };
  const id = String(input.id ?? "");
  const actor = await authorize("ModuleBuilder", id ? "update" : "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };

  const errors: Record<string, string> = {};
  const name = plainText(String(input.name ?? "")).slice(0, 150);
  if (!name) errors.name = "Module name is required";
  const slug = toSlug(String(input.slug ?? "") || name).slice(0, 80);
  if (!slug) errors.slug = "Slug is required";
  else if (RESERVED_SLUGS.includes(slug)) errors.slug = `"${slug}" is used by the system. Choose another slug.`;
  const category = MODULE_CATEGORIES.some((item) => item.value === input.category) ? String(input.category) : "";
  if (!category) errors.category = "Select Module Category";
  const type = MODULE_TYPES.some((item) => item.value === input.type) ? String(input.type) : "";
  if (!type) errors.type = "Select Module Type";

  const { columns, fields, problems } = cleanModuleLayout(input.layout);
  const slugKey = String(input.slug_key ?? "");
  const slugField = fields.find((field) => field.name === slugKey && isSlugSource(field));
  if (type === "multi_page" && !slugField) errors.slug_key = "Dynamic Slug Key is required";
  if (problems.length > 0)
    return { ok: false, message: ["Please fix the fields of the module:", ...problems].join("\n"), errors };
  if (Object.keys(errors).length > 0)
    return { ok: false, message: Object.values(errors).join("\n"), errors };

  await connectDb();
  if (id && !/^[0-9a-f]{24}$/.test(id)) return { ok: false, message: "Module not found" };
  const existing = id ? await ModuleDef.findOne({ _id: id, deleted_at: null }) : null;
  if (id && !existing) return { ok: false, message: "Module not found" };
  if (await ModuleDef.exists({ slug, ...(existing ? { _id: { $ne: existing._id } } : {}) }))
    return { ok: false, message: "Another module already uses this slug (check the Trash too).", errors: { slug: "Another module already uses this slug." } };

  const options = {
    status_column: input.status_column === true,
    manage_revision: input.manage_revision === true,
    soft_delete: input.soft_delete === true,
    sitemap: input.sitemap === true && input.public_page === true,
    enable_api: input.enable_api === true,
    export_to_excel: input.export_to_excel === true,
    public_page: input.public_page === true,
  };
  const valueFields = fields.filter((field) => field.type !== "button");
  const doc = existing ?? new ModuleDef();
  doc.set({
    name,
    slug,
    category,
    type,
    icon: String(input.icon ?? "")
      .replace(/[^a-z0-9-]/g, "")
      .slice(0, 60),
    slug_key: slugField ? slugKey : "",
    layout: columns,
    fields,
    list_columns: mergeListColumns((existing?.list_columns as ListColumn[] | undefined) ?? [], valueFields, { status: options.status_column }),
    ...options,
  });
  doc.markModified("layout");
  doc.markModified("fields");
  doc.markModified("list_columns");
  await doc.save();
  await logActivity({
    module: "ModuleBuilder",
    action: existing ? "updated" : "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(doc._id),
    summary: `${existing ? "Updated" : "Created"} module "${name}"`,
  });
  // The sidebar lists the modules, so every admin screen changes.
  revalidatePath("/admin", "layout");
  return {
    ok: true,
    message: existing ? "Module Updated Successfully" : `Module "${name}" created successfully!`,
    id: String(doc._id),
  };
}

/** Makes a new key for the module's write API. The key is shown once; only its hash is kept. */
export async function regenerateApiKeyAction(id: string): Promise<{ ok: boolean; message: string; key?: string }> {
  const actor = await authorize("ModuleBuilder", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!/^[0-9a-f]{24}$/.test(String(id))) return { ok: false, message: "Module not found" };
  await connectDb();
  const doc = await ModuleDef.findOne({ _id: id, deleted_at: null });
  if (!doc) return { ok: false, message: "Module not found" };
  const key = `sk_${randomToken(24)}`;
  doc.set({ api_key_hash: createHash("sha256").update(key).digest("hex"), api_key_hint: key.slice(-4) });
  await doc.save();
  await logActivity({
    module: "ModuleBuilder",
    action: "api_key",
    actorId: actor.id,
    actorName: actor.name,
    targetId: id,
    summary: `New API key for module "${doc.name}"`,
  });
  revalidatePath(`/admin/modules/${id}/edit`);
  return { ok: true, message: "New API key created. Copy it now: it will not be shown again.", key };
}
