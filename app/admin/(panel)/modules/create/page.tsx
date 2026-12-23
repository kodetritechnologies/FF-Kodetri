import type { Metadata } from "next";
import { ModuleBuilder } from "@/components/admin/module-builder/builder";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { builderChoices } from "@/lib/modules/builder-data";
import { starterLayout } from "@/lib/modules/fields";
import { MODULE_MENU } from "../menu";

export const metadata: Metadata = { title: "Create Module" };
export const dynamic = "force-dynamic";

export default async function CreateModulePage() {
  await requirePermission("ModuleBuilder", "create");
  const choices = await builderChoices();
  return (
    <>
      <ModuleBar label="Create Module" items={MODULE_MENU} />
      <ModuleBuilder
        isEdit={false}
        initial={{
          id: "",
          name: "",
          slug: "",
          category: "cms",
          type: "multi_page",
          icon: "",
          slug_key: "",
          status_column: true,
          manage_revision: false,
          soft_delete: true,
          sitemap: false,
          enable_api: false,
          export_to_excel: false,
          public_page: false,
        }}
        initialLayout={starterLayout()}
        {...choices}
      />
    </>
  );
}
