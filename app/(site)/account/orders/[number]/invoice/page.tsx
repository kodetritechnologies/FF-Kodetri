import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Invoice, invoiceStore } from "@/components/store/invoice";
import { connectDb } from "@/lib/db";
import { Order } from "@/models/Order";
import { requireCustomer } from "../../../shell";

export const metadata: Metadata = { title: "Invoice", robots: { index: false, follow: false } };

export default async function MyInvoicePage({ params }: { params: Promise<{ number: string }> }) {
  const number = decodeURIComponent((await params).number);
  const customer = await requireCustomer(`/account/orders/${encodeURIComponent(number)}/invoice`);
  await connectDb();
  const order = await Order.findOne({ number, customer: customer.id, deleted_at: null }).lean();
  if (!order) notFound();
  const { store, timeZone } = await invoiceStore();
  return <Invoice order={order} store={store} timeZone={timeZone} />;
}
