import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { moduleList } from "@/lib/cms/modules";

export const metadata: Metadata = { title: "Trash Modules" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RecordListPage def={moduleList} searchParams={searchParams} trash />;
}
