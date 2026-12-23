import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { RecordFormPage } from "@/components/admin/module-records/record-form-page";
import { RecordListPage } from "@/components/admin/module-records/record-list-page";
import { getModuleBySlug } from "@/lib/modules/load";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const def = await getModuleBySlug((await params).slug);
  return { title: def ? (def.type === "single_page" ? def.name : `All ${def.name}`) : "Module" };
}

/** A module's record list; for a single page module, the screen of its one record. */
export default async function ModuleRecordsPage({ params, searchParams }: Props) {
  const def = await getModuleBySlug((await params).slug);
  if (!def) notFound();
  if (def.type === "single_page") return <RecordFormPage def={def} recordId={null} />;
  return <RecordListPage def={def} searchParams={searchParams} />;
}
