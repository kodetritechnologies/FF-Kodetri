import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { pagesList } from "../list-def";

export const metadata: Metadata = { title: "Trash Pages" };

export default function PagesTrashPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RecordListPage def={pagesList} searchParams={searchParams} trash />;
}
