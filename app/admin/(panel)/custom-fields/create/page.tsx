import type { Metadata } from "next";
import { CustomFieldEditor } from "@/components/admin/custom-field-editor";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { CUSTOM_FIELD_MENU } from "../menu";

export const metadata: Metadata = { title: "Create Custom Field Group" };

export default async function CreateCustomFieldPage() {
  await requirePermission("CustomField", "create");
  return (
    <>
      <ModuleBar label="Create Custom Field" items={CUSTOM_FIELD_MENU} addHref="/admin/custom-fields/create" />
      <CustomFieldEditor initial={{ id: "", name: "", module: "", fields: [] }} />
    </>
  );
}
