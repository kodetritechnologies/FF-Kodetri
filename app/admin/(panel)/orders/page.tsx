import type { Metadata } from "next";
import { OrderList } from "./order-list";

export const metadata: Metadata = { title: "Orders" };
export const dynamic = "force-dynamic";

export default function OrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <OrderList searchParams={searchParams} />;
}
