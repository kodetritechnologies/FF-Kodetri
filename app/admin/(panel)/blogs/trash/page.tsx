import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { blogsList } from "../list-def";

export const metadata: Metadata = { title: "Trash Blogs" };

export default function BlogsTrashPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={blogsList} searchParams={searchParams} trash />;
}
