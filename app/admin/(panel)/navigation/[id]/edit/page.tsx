import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { menuLocation } from "@/lib/cms/menu-locations";
import { NAVIGATION_MENU } from "@/lib/cms/navigation";
import { getMenuSources } from "@/lib/cms/navigation-sources";
import { connectDb } from "@/lib/db";
import { Navigation } from "@/models/Navigation";
import { NavigationForm } from "../../navigation-form";
import type { TreeItem } from "../../tree";

export const metadata: Metadata = { title: "Edit Navigation" };

export default async function EditNavigationPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("Navigation", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const navigation = await Navigation.findOne({ _id: id, deleted_at: null }).lean();
  if (!navigation) notFound();
  const sources = await getMenuSources();
  const label = menuLocation(navigation.name)?.name ?? navigation.name;

  return (
    <>
      <ModuleBar label="Edit navigation" items={NAVIGATION_MENU} addHref="/admin/navigation/create" />
      <Flash
        params={await searchParams}
        messages={{ created: `Navigation "${label}" created successfully!`, updated: `Navigation "${label}" updated successfully!` }}
      />
      <NavigationForm
        pages={sources.pages}
        categories={sources.categories}
        // JSON round trip: the stored tree is plain data, but must cross to the browser as such.
        navigation={{ id, name: navigation.name, tree: JSON.parse(JSON.stringify(navigation.value ?? [])) as TreeItem[] }}
      />
    </>
  );
}
