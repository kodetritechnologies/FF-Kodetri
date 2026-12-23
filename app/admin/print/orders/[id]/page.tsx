import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Invoice, invoiceStore } from "@/components/store/invoice";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { Order } from "@/models/Order";

export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function AdminInvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("Order", "view");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const order = await Order.findById(id).lean();
  if (!order) notFound();
  const { store, timeZone } = await invoiceStore();
  return <Invoice order={order} store={store} timeZone={timeZone} />;
}
