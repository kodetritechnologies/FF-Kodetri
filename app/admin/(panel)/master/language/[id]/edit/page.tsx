import type { Metadata } from "next";
import { LanguageScreen } from "../../screen";

export const metadata: Metadata = { title: "Edit Language" };

export default async function EditLanguagePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <LanguageScreen id={(await params).id} searchParams={searchParams} />;
}
