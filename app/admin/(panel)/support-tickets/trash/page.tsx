import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { ticketList } from "@/lib/cms/inquiry";

export const metadata: Metadata = { title: "Trash Support Tickets" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={ticketList} searchParams={searchParams} trash />;
}
