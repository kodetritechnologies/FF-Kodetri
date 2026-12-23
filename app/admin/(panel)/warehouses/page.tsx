import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { warehouseList } from "./list-def";

export const metadata: Metadata = { title: "Warehouses" };
export const dynamic = "force-dynamic";

export default function WarehousesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={warehouseList} searchParams={searchParams} />;
}
