import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { mobileScreenList } from "./list-def";

export const metadata: Metadata = { title: "Mobile App Screens" };
export const dynamic = "force-dynamic";

export default function MobileScreensPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={mobileScreenList} searchParams={searchParams} />;
}
