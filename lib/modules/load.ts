import "server-only";
import { cache } from "react";
import { connectDb } from "@/lib/db";
import { modulePermissionKey, type ModulePermissionKey } from "@/lib/permissions";
import { siteCached } from "@/lib/site/site-cache";
import { ModuleDef } from "@/models/ModuleDef";
import type { ListColumn, ModuleCategory, ModuleColumn, ModuleField, ModuleType } from "./fields";

/** A module definition as the rest of the code uses it. */
export interface ModuleInfo {
  id: string;
  name: string;
  slug: string;
  category: ModuleCategory;
  type: ModuleType;
  icon: string;
  slugKey: string;
  layout: ModuleColumn[];
  fields: ModuleField[];
  listColumns: ListColumn[];
  statusColumn: boolean;
  manageRevision: boolean;
  softDelete: boolean;
  sitemap: boolean;
  enableApi: boolean;
  exportToExcel: boolean;
  publicPage: boolean;
  apiKeyHint: string;
  permission: ModulePermissionKey;
  /** Admin address of the records: /admin/dynamic-module/<slug>. */
  basePath: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean ModuleDef document
export function toModuleInfo(doc: any): ModuleInfo {
  const id = String(doc._id);
  return {
    id,
    name: doc.name,
    slug: doc.slug,
    category: doc.category,
    type: doc.type,
    icon: doc.icon ?? "",
    slugKey: doc.slug_key ?? "",
    layout: (doc.layout ?? []) as ModuleColumn[],
    fields: ((doc.fields ?? []) as ModuleField[]).filter((field) => field.type !== "button"),
    listColumns: (doc.list_columns ?? []) as ListColumn[],
    statusColumn: doc.status_column === true,
    manageRevision: doc.manage_revision === true,
    softDelete: doc.soft_delete !== false,
    sitemap: doc.sitemap === true,
    enableApi: doc.enable_api === true,
    exportToExcel: doc.export_to_excel === true,
    publicPage: doc.public_page === true,
    apiKeyHint: doc.api_key_hint ?? "",
    permission: modulePermissionKey(id),
    basePath: `/admin/dynamic-module/${doc.slug}`,
  };
}

/** Every module that is not in the trash, oldest first. Cached per website across requests. */
export const listModules = cache(async (): Promise<ModuleInfo[]> =>
  siteCached("modules:defs", async () => {
    await connectDb();
    const docs = await ModuleDef.find({ deleted_at: null }).sort({ created_at: 1 }).lean();
    return docs.map(toModuleInfo);
  }),
);

export async function getModuleBySlug(slug: string): Promise<ModuleInfo | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  return (await listModules()).find((item) => item.slug === slug) ?? null;
}
