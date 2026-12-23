import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecordListPage } from "@/components/admin/module-records/record-list-page";
import { getModuleBySlug } from "@/lib/modules/load";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const def = await getModuleBySlug((await params).slug);
  return { title: def ? `Trash ${def.name}` : "Module" };
}

export default async function ModuleTrashPage({ params, searchParams }: Props) {
  const def = await getModuleBySlug((await params).slug);
  if (!def || def.type === "single_page" || !def.softDelete) notFound();
  return <RecordListPage def={def} searchParams={searchParams} trash />;
}
