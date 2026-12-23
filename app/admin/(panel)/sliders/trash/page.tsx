import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { sliderList } from "@/lib/cms/slider";

export const metadata: Metadata = { title: "Trash Sliders" };

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={sliderList} searchParams={searchParams} trash />;
}
