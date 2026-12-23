import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { warehouseList } from "../list-def";

export const metadata: Metadata = { title: "Trash Warehouses" };
export const dynamic = "force-dynamic";

export default function TrashWarehousesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={warehouseList} searchParams={searchParams} trash />;
}
