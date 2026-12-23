import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleBuilder } from "@/components/admin/module-builder/builder";
import { ApiKeyCard } from "@/components/admin/module-builder/api-key-card";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { builderChoices } from "@/lib/modules/builder-data";
import type { ModuleColumn } from "@/lib/modules/fields";
import { ModuleDef } from "@/models/ModuleDef";
import { MODULE_MENU } from "../../menu";

export const metadata: Metadata = { title: "Edit Module" };
export const dynamic = "force-dynamic";

export default async function EditModulePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("ModuleBuilder", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const doc = await ModuleDef.findOne({ _id: id, deleted_at: null }).lean();
  if (!doc) notFound();
  const choices = await builderChoices();
  return (
    <>
      <ModuleBar label="Edit Module" items={MODULE_MENU} />
      <ModuleBuilder
        key={String(doc.updated_at)}
        isEdit
        initial={{
          id,
          name: doc.name,
          slug: doc.slug,
          category: doc.category,
          type: doc.type,
          icon: doc.icon,
          slug_key: doc.slug_key,
          status_column: doc.status_column,
          manage_revision: doc.manage_revision,
          soft_delete: doc.soft_delete,
          sitemap: doc.sitemap,
          enable_api: doc.enable_api,
          export_to_excel: doc.export_to_excel,
          public_page: doc.public_page,
        }}
        initialLayout={JSON.parse(JSON.stringify(doc.layout ?? [])) as ModuleColumn[]}
        {...choices}
      />
      {doc.enable_api ? <ApiKeyCard id={id} slug={doc.slug} hint={doc.api_key_hint} /> : null}
    </>
  );
}
