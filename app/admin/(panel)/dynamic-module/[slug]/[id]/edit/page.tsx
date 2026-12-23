import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { RecordFormPage } from "@/components/admin/module-records/record-form-page";
import { getModuleBySlug } from "@/lib/modules/load";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const def = await getModuleBySlug((await params).slug);
  return { title: def ? `Edit ${def.name}` : "Module" };
}

export default async function EditModuleRecordPage({ params }: Props) {
  const { slug, id } = await params;
  const def = await getModuleBySlug(slug);
  if (!def) notFound();
  if (def.type === "single_page") redirect(def.basePath);
  return <RecordFormPage def={def} recordId={id} />;
}
