import type { Metadata } from "next";
import Link from "next/link";
import { money } from "@/components/store/money";
import { connectDb } from "@/lib/db";
import { Order } from "@/models/Order";
import { OrderBadges } from "../order-badges";
import { AccountShell, requireCustomer } from "../shell";

export const metadata: Metadata = { title: "My Orders", robots: { index: false, follow: false } };

export default async function MyOrdersPage() {
  const customer = await requireCustomer("/account/orders");
  await connectDb();
  const orders = await Order.find({ customer: customer.id, deleted_at: null }).sort({ created_at: -1 }).limit(100).select("number total currency status payment_status created_at items").lean();
  return (
    <AccountShell title="My Orders" active="/account/orders" customer={customer}>
      {orders.length === 0 ? (
        <p className="text-body-secondary">
          No orders yet. <Link href="/shop">Start shopping</Link>
        </p>
      ) : (
        <div className="table-responsive">
          <table className="table align-middle">
            <thead>
              <tr>
                <th>Order</th>
                <th>Date</th>
                <th>Items</th>
                <th>Status</th>
                <th className="text-end">Total</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.number} data-testid="my-order">
                  <td>
                    <Link href={`/account/orders/${encodeURIComponent(order.number)}`} className="fw-semibold">
                      #{order.number}
                    </Link>
                  </td>
                  <td className="small">{new Date(order.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</td>
                  <td className="small">{order.items.reduce((sum, item) => sum + item.quantity, 0)}</td>
                  <td>
                    <OrderBadges status={order.status} payment={order.payment_status} />
                  </td>
                  <td className="text-end">{money(order.currency?.symbol ?? "", order.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AccountShell>
  );
}
