import type { Metadata } from "next";
import Link from "next/link";
import { money } from "@/components/store/money";
import { connectDb } from "@/lib/db";
import { Order } from "@/models/Order";
import { Wishlist } from "@/models/Wishlist";
import { SupportTicket } from "@/models/SupportTicket";
import { Coupon } from "@/models/Coupon";
import { AccountShell, requireCustomer } from "./shell";
import { OrderBadges } from "./order-badges";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";

export const metadata: Metadata = { title: "My Account", robots: { index: false, follow: false } };

export default async function AccountPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const customer = await requireCustomer("/account");
  await connectDb();
  const now = new Date();
  const [orders, count, wishlist, ticketsCount, couponsCount] = await Promise.all([
    Order.find({ customer: customer.id, deleted_at: null }).sort({ created_at: -1 }).limit(5).select("number total currency status payment_status created_at").lean(),
    Order.countDocuments({ customer: customer.id, deleted_at: null }),
    Wishlist.findOne({ customer: customer.id }).select("items").lean(),
    SupportTicket.countDocuments({
      deleted_at: null,
      $or: [{ email: (customer.email || "").toLowerCase() }, ...(customer.phone ? [{ phone: customer.phone }] : [])],
    }),
    Coupon.countDocuments({
      active: true,
      deleted_at: null,
      $and: [
        { $or: [{ starts_at: null }, { starts_at: { $lte: now } }] },
        { $or: [{ ends_at: null }, { ends_at: { $gte: now } }] },
        { $or: [{ customers: { $size: 0 } }, { customers: { $exists: false } }, { customers: customer.id }] },
      ],
    }),
  ]);
  return (
    <AccountShell title="My Account" active="/account" customer={customer}>
      {(await searchParams).reset ? (
        <AutoDismissAlert className="alert alert-success" clearUrlParams>
          Your new password is saved.
        </AutoDismissAlert>
      ) : null}
      <h2 className="h5">Hello, {customer.name}</h2>
      <div className="row g-3 my-2">
        {[
          { label: "Orders", value: count, href: "/account/orders", icon: "bag-check" },
          { label: "Wishlist", value: wishlist?.items.length ?? 0, href: "/account/wishlist", icon: "heart" },
          { label: "Coupons", value: couponsCount, href: "/account/coupons", icon: "ticket-perforated" },
          { label: "Tickets", value: ticketsCount, href: "/account/support-tickets", icon: "headset" },
        ].map((card) => (
          <div key={card.label} className="col-6 col-md-3">
            <Link href={card.href} className="card text-decoration-none h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <i className={`bi bi-${card.icon} fs-3 text-primary`} aria-hidden="true" />
                <div>
                  <div className="fs-5 fw-semibold text-body">{card.value}</div>
                  <div className="small text-body-secondary">{card.label}</div>
                </div>
              </div>
            </Link>
          </div>
        ))}
      </div>
      <h3 className="h6 mt-4">Recent orders</h3>
      {orders.length === 0 ? (
        <p className="text-body-secondary">
          No orders yet. <Link href="/shop">Start shopping</Link>
        </p>
      ) : (
        <div className="list-group">
          {orders.map((order) => (
            <Link key={order.number} href={`/account/orders/${encodeURIComponent(order.number)}`} className="list-group-item list-group-item-action d-flex justify-content-between align-items-center flex-wrap gap-2">
              <span className="fw-semibold">#{order.number}</span>
              <OrderBadges status={order.status} payment={order.payment_status} />
              <span>{money(order.currency?.symbol ?? "", order.total)}</span>
            </Link>
          ))}
        </div>
      )}
    </AccountShell>
  );
}
