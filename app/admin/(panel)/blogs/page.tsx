import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { blogsList } from "./list-def";

export const metadata: Metadata = { title: "Blogs" };

export default function BlogsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={blogsList} searchParams={searchParams} />;
}
