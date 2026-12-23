import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { marketingList } from "@/lib/cms/marketing";

export const metadata: Metadata = { title: "Trash Marketing" };

export default function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RecordListPage def={marketingList} searchParams={searchParams} trash />;
}
