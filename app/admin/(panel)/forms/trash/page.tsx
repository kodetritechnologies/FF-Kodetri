import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { formList } from "@/lib/cms/forms";

export const metadata: Metadata = { title: "Trash Forms" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RecordListPage def={formList} searchParams={searchParams} trash />;
}
