import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CustomFieldEditor } from "@/components/admin/custom-field-editor";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import type { CustomFieldDef } from "@/lib/custom-fields/types";
import { connectDb } from "@/lib/db";
import { CustomField } from "@/models/CustomField";
import { CUSTOM_FIELD_MENU } from "../../menu";

export const metadata: Metadata = { title: "Edit Custom Field Group" };
export const dynamic = "force-dynamic";

export default async function EditCustomFieldPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("CustomField", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const doc = await CustomField.findOne({ _id: id, deleted_at: null }).lean();
  if (!doc) notFound();
  return (
    <>
      <ModuleBar label="Edit Custom Field" items={CUSTOM_FIELD_MENU} addHref="/admin/custom-fields/create" />
      <CustomFieldEditor
        key={String(doc.updated_at)}
        initial={{ id, name: doc.name, module: doc.module, fields: JSON.parse(JSON.stringify(doc.fields ?? [])) as CustomFieldDef[] }}
      />
    </>
  );
}
