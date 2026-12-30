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
  const firstName = customer.name.trim().split(/\s+/)[0] || customer.name;
  const stats = [
    { label: "Orders", value: count, href: "/account/orders", icon: "bag-check", tone: "primary" },
    { label: "Wishlist", value: wishlist?.items.length ?? 0, href: "/account/wishlist", icon: "heart", tone: "rose" },
    { label: "Coupons", value: couponsCount, href: "/account/coupons", icon: "ticket-perforated", tone: "amber" },
    { label: "Tickets", value: ticketsCount, href: "/account/support-tickets", icon: "headset", tone: "emerald" },
  ] as const;

  return (
    <AccountShell title="My Account" active="/account" customer={customer}>
      {(await searchParams).reset ? (
        <AutoDismissAlert className="alert alert-success mb-0" clearUrlParams>
          Your new password is saved.
        </AutoDismissAlert>
      ) : null}

      <div className="card site-acct-welcome">
        <div className="card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
          <div>
            <span className="site-acct-kicker">Customer Portal</span>
            <h2 className="h4 fw-bold mb-1 mt-1">Hello, {firstName}</h2>
            <p className="small text-body-secondary mb-0">
              Track your orders, manage saved delivery addresses, and check coupons in one place.
            </p>
          </div>
          <Link href="/shop" className="btn btn-primary btn-sm">
            Continue Shopping →
          </Link>
        </div>
      </div>

      <div className="row g-3">
        {stats.map((card) => (
          <div key={card.label} className="col-6 col-xl-3">
            <Link href={card.href} className="card site-acct-stat text-decoration-none h-100">
              <div className="card-body d-flex align-items-center gap-3">
                <div className={`site-acct-stat-icon is-${card.tone}`} aria-hidden="true">
                  <i className={`bi bi-${card.icon}`} />
                </div>
                <div>
                  <div className="fs-4 fw-bold lh-1 mb-1 text-body">{card.value}</div>
                  <div className="small fw-semibold text-body-secondary">{card.label}</div>
                </div>
              </div>
            </Link>
          </div>
        ))}
      </div>

      <div className="card site-acct-orders-card">
        <div className="card-header d-flex justify-content-between align-items-center gap-2">
          <h3 className="h6 fw-bold mb-0">Recent Orders</h3>
          <Link href="/account/orders" className="small text-decoration-none fw-semibold">
            View all →
          </Link>
        </div>
        {orders.length === 0 ? (
          <div className="card-body text-center py-5">
            <i className="bi bi-bag fs-2 text-body-secondary d-block mb-2" aria-hidden="true" />
            <p className="text-body-secondary mb-3">You have not placed any orders yet.</p>
            <Link href="/shop" className="btn btn-outline-primary btn-sm">
              Start Shopping
            </Link>
          </div>
        ) : (
          <div className="site-acct-order-list">
            {orders.map((order) => (
              <Link
                key={order.number}
                href={`/account/orders/${encodeURIComponent(order.number)}`}
                className="site-acct-order-row text-decoration-none"
              >
                <div>
                  <div className="fw-bold text-body">#{order.number}</div>
                  <div className="small text-body-secondary">
                    {new Date(order.created_at).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </div>
                </div>
                <OrderBadges status={order.status} payment={order.payment_status} />
                <div className="d-flex align-items-center gap-3 ms-auto">
                  <strong className="text-body">{money(order.currency?.symbol ?? "", order.total)}</strong>
                  <span className="small fw-semibold site-acct-view-pill">
                    View <i className="bi bi-arrow-right-short" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AccountShell>
  );
}
