import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { navigationList } from "@/lib/cms/navigation";

export const metadata: Metadata = { title: "Trash Navigation" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={navigationList} searchParams={searchParams} trash />;
}
