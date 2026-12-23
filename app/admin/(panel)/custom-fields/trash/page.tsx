import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { customFieldList } from "@/lib/cms/custom-fields";

export const metadata: Metadata = { title: "Trashed Custom Fields" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RecordListPage def={customFieldList} searchParams={searchParams} trash />;
}
