import type { Metadata } from "next";
import { OrderList } from "../order-list";

export const metadata: Metadata = { title: "Trash Orders" };
export const dynamic = "force-dynamic";

export default function TrashOrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <OrderList searchParams={searchParams} trash />;
}
