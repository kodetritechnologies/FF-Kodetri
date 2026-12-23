import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { mailTemplateList } from "@/lib/cms/mail-templates";

export const metadata: Metadata = { title: "Mail Templates" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RecordListPage def={mailTemplateList} searchParams={searchParams} />;
}
