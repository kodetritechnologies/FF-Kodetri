import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { inquiryList } from "@/lib/cms/inquiry";

export const metadata: Metadata = { title: "Trash Inquiry" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={inquiryList} searchParams={searchParams} trash />;
}
