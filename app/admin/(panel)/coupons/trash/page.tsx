import type { Metadata } from "next";
import { RecordListPage } from "@/components/admin/record-list-page";
import { couponList } from "../list-def";

export const metadata: Metadata = { title: "Trash Coupons" };
export const dynamic = "force-dynamic";

export default function TrashCouponsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RecordListPage def={couponList} searchParams={searchParams} trash />;
}
