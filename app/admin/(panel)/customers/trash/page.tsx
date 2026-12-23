import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { customerList } from "../list-def";

export const metadata: Metadata = { title: "Trash Customers" };
export const dynamic = "force-dynamic";

export default function TrashCustomersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={customerList} searchParams={searchParams} trash />;
}
