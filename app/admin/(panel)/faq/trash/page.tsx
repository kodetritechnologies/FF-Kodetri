import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { faqList } from "@/lib/cms/faq";

export const metadata: Metadata = { title: "Trash FAQ" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={faqList} searchParams={searchParams} trash />;
}
