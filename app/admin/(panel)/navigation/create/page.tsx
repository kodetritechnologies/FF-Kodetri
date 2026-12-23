import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { NAVIGATION_MENU } from "@/lib/cms/navigation";
import { getMenuSources } from "@/lib/cms/navigation-sources";
import { NavigationForm } from "../navigation-form";

export const metadata: Metadata = { title: "Create Navigation" };

export default async function CreateNavigationPage() {
  await requirePermission("Navigation", "create");
  const sources = await getMenuSources();
  return (
    <>
      <ModuleBar label="Create navigation" items={NAVIGATION_MENU} addHref="/admin/navigation/create" />
      <NavigationForm pages={sources.pages} categories={sources.categories} />
    </>
  );
}
