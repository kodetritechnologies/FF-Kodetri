import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { mobileScreenList } from "../list-def";

export const metadata: Metadata = { title: "Trash Screens" };
export const dynamic = "force-dynamic";

export default function TrashMobileScreensPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={mobileScreenList} searchParams={searchParams} trash />;
}
