import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { money } from "@/components/store/money";
import { connectDb } from "@/lib/db";
import { getSite } from "@/lib/site";
import { formatDateTime } from "@/lib/format";
import { Order } from "@/models/Order";
import { OrderBadges } from "../../order-badges";
import { AccountShell, requireCustomer } from "../../shell";
import { OrderActions } from "./order-actions";

export const metadata: Metadata = { title: "Order Details", robots: { index: false, follow: false } };

export default async function MyOrderPage({ params, searchParams }: { params: Promise<{ number: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const number = decodeURIComponent((await params).number);
  const customer = await requireCustomer(`/account/orders/${encodeURIComponent(number)}`);
  await connectDb();
  const order = await Order.findOne({ number, customer: customer.id, deleted_at: null }).lean();
  if (!order) notFound();
  const query = await searchParams;
  const site = await getSite();
  const symbol = order.currency?.symbol ?? "";
  const address = order.shipping_address;
  // An online payment (or a COD advance) that failed or was left can be tried again.
  const canPay = order.status === "pending" && ["pending", "failed"].includes(order.payment_status) && order.payments.length > 0;
  const canCancel = ["pending", "confirmed"].includes(order.status) && !["paid", "partially_paid"].includes(order.payment_status);
  return (
    <AccountShell title={`Order #${order.number}`} active="/account/orders" customer={customer}>
      {query.placed ? (
        query.payment === "failed" ? (
          <div className="alert alert-danger" data-testid="order-banner">The payment did not go through. You can try again below; your order is kept for an hour.</div>
        ) : query.payment === "cancelled" ? (
          <div className="alert alert-warning" data-testid="order-banner">The payment was cancelled. You can pay below; your order is kept for an hour.</div>
        ) : (
          <div className="alert alert-success" data-testid="order-banner">
            <i className="bi bi-check-circle me-1" aria-hidden="true" />
            Thank you! Your order is placed{order.payment_status === "paid" ? " and paid" : ""}. A confirmation was emailed to {order.email}.
          </div>
        )
      ) : null}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div className="small text-body-secondary">
          Placed {formatDateTime(order.created_at, site?.timezone)} ·{" "}
          <a href={`/account/orders/${encodeURIComponent(order.number)}/invoice`} target="_blank" rel="noreferrer">
            Invoice
          </a>
        </div>
        <OrderBadges status={order.status} payment={order.payment_status} />
      </div>
      <div className="table-responsive">
        <table className="table align-middle">
          <thead>
            <tr>
              <th>Product</th>
              <th>Price</th>
              <th>Qty</th>
              <th className="text-end">Total</th>
            </tr>
          </thead>
          <tbody>
            {order.items.map((item, index) => (
              <tr key={index}>
                <td>
                  {item.name}
                  {item.variant_name ? <div className="small text-body-secondary">{item.variant_name}</div> : null}
                  {item.digital && ["paid"].includes(order.payment_status) ? (
                    <div>
                      <Link href="/account/downloads" className="small">
                        Download
                      </Link>
                    </div>
                  ) : null}
                </td>
                <td>{money(symbol, item.unit_price)}</td>
                <td>{item.quantity}</td>
                <td className="text-end">{money(symbol, item.total)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="small">
            <tr>
              <td colSpan={3} className="text-end">Subtotal</td>
              <td className="text-end">{money(symbol, order.subtotal)}</td>
            </tr>
            {order.discount ? (
              <tr>
                <td colSpan={3} className="text-end">Discount {order.coupon ? `(${order.coupon})` : ""}</td>
                <td className="text-end">−{money(symbol, order.discount)}</td>
              </tr>
            ) : null}
            <tr>
              <td colSpan={3} className="text-end">Shipping</td>
              <td className="text-end">{money(symbol, order.shipping)}</td>
            </tr>
            <tr>
              <td colSpan={3} className="text-end">Tax</td>
              <td className="text-end">{money(symbol, order.tax)}</td>
            </tr>
            {order.donation ? (
              <tr>
                <td colSpan={3} className="text-end">Donation</td>
                <td className="text-end" data-testid="order-donation">
                  {money(symbol, order.donation)}
                </td>
              </tr>
            ) : null}
            <tr className="fw-bold">
              <td colSpan={3} className="text-end">Total</td>
              <td className="text-end" data-testid="order-total">
                {money(symbol, order.total)}
              </td>
            </tr>
            {order.due > 0 && order.due < order.total ? (
              <tr>
                <td colSpan={3} className="text-end">To pay on delivery</td>
                <td className="text-end">{money(symbol, order.due)}</td>
              </tr>
            ) : null}
          </tfoot>
        </table>
      </div>
      <div className="row g-3">
        <div className="col-md-6">
          <div className="card h-100">
            <div className="card-body small">
              <div className="fw-semibold mb-1">Delivery address</div>
              {address?.name}
              <br />
              {address?.line1}
              {address?.landmark ? `, ${address.landmark}` : ""}
              <br />
              {[address?.city, address?.state, address?.pincode].filter(Boolean).join(", ")}
              <br />
              {address?.country}
              <br />
              {address?.phone}
            </div>
          </div>
        </div>
        <div className="col-md-6">
          <div className="card h-100">
            <div className="card-body small">
              <div className="fw-semibold mb-1">Payment</div>
              {order.payment_method === "cod" ? "Cash on Delivery" : order.payment_method}
              {order.tracking?.number ? (
                <>
                  <div className="fw-semibold mt-2">Tracking</div>
                  {order.tracking.carrier} {order.tracking.url ? <a href={order.tracking.url} target="_blank" rel="noreferrer">{order.tracking.number}</a> : order.tracking.number}
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>
      <OrderActions number={order.number} canPay={canPay} canCancel={canCancel} />
    </AccountShell>
  );
}
