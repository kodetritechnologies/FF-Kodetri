import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { EDITABLE_STATUSES } from "@/lib/store/admin-order";
import { NEXT_STATUS, STATUS_LABEL } from "@/lib/store/order-admin";
import { Order } from "@/models/Order";
import { Warehouse } from "@/models/Warehouse";
import { ORDER_MENU, PAYMENT_BADGE, PAYMENT_LABEL, STATUS_BADGE } from "../menu";
import { walletBalance } from "@/lib/store/wallet";
import { OrderPanel } from "./order-panel";

export const metadata: Metadata = { title: "Order" };
export const dynamic = "force-dynamic";

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePermission("Order", "view");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const order = await Order.findById(id).lean();
  if (!order) notFound();
  const site = await getSite();
  const symbol = order.currency?.symbol ?? "";
  const money = (value: number) => `${symbol}${value.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  const warehouses = new Map((await Warehouse.find({ _id: { $in: order.items.flatMap((item) => (item.allocations ?? []).map((row) => row.warehouse)) } }).select("name").lean()).map((row) => [String(row._id), row.name]));
  const paid = order.payments.filter((payment) => payment.status === "paid").reduce((sum, payment) => sum + (payment.amount ?? 0), 0);
  const refunded = order.payments.filter((payment) => payment.status === "refunded").reduce((sum, payment) => sum + (payment.amount ?? 0), 0);
  const address = (row: typeof order.billing) => (
    <div className="small">
      <div className="fw-semibold">{row?.name}</div>
      {row?.company ? <div>{row.company}</div> : null}
      {row?.line1}
      {row?.landmark ? `, ${row.landmark}` : ""}
      <br />
      {[row?.city, row?.state, row?.pincode].filter(Boolean).join(", ")}
      <br />
      {row?.country}
      <br />
      {row?.phone} {row?.email ? `· ${row.email}` : ""}
    </div>
  );
  return (
    <>
      <ModuleBar
        label={`Order #${order.number}`}
        items={ORDER_MENU}
        extra={
          <div className="d-flex gap-2">
            {can(admin.access, "Order", "update") && (EDITABLE_STATUSES as readonly string[]).includes(order.status) && !order.payments.some((payment) => payment.status === "refunded") ? (
              <Link href={`/admin/orders/${id}/edit`} className="btn btn-outline-primary">
                <i className="bi bi-pencil me-1" aria-hidden="true" />
                Edit Order
              </Link>
            ) : null}
            <Link href={`/admin/print/orders/${id}`} className="btn btn-outline-secondary" target="_blank">
              <i className="bi bi-receipt me-1" aria-hidden="true" />
              Invoice
            </Link>
          </div>
        }
      />
      <div className="d-flex flex-wrap gap-2 align-items-center mb-3">
        <span className={`badge fs-6 text-capitalize ${STATUS_BADGE[order.status] ?? "bg-secondary"}`} data-testid="admin-order-status">
          {order.status}
        </span>
        <span className={`badge fs-6 ${PAYMENT_BADGE[order.payment_status] ?? "bg-secondary"}`} data-testid="admin-payment-status">
          {PAYMENT_LABEL[order.payment_status] ?? order.payment_status}
        </span>
        <span className="small text-body-secondary">
          Placed {formatDateTime(order.created_at, site?.timezone)} · {order.source === "admin" ? `by ${order.created_by}` : "on the website"}
        </span>
      </div>
      <div className="row g-3">
        <div className="col-lg-8 u-stack">
          <div className="card">
            <div className="table-responsive">
              <table className="table align-middle mb-0">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Price</th>
                    <th>Qty</th>
                    <th>Tax</th>
                    <th className="text-end">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {order.items.map((item, index) => (
                    <tr key={index}>
                      <td>
                        {item.product ? <Link href={`/admin/products/${item.product}/edit`}>{item.name}</Link> : item.name}
                        {item.variant_name ? <div className="small text-body-secondary">{item.variant_name}</div> : null}
                        <div className="small text-body-secondary">
                          {item.sku ? `SKU ${item.sku}` : ""}
                          {(item.allocations ?? []).length ? ` · from ${(item.allocations ?? []).map((row) => `${warehouses.get(String(row.warehouse)) ?? "warehouse"} (${row.quantity})`).join(", ")}` : ""}
                        </div>
                      </td>
                      <td>{money(item.unit_price)}</td>
                      <td>{item.quantity}</td>
                      <td className="small">{item.tax_rate ? `${item.tax_rate}%` : "—"}</td>
                      <td className="text-end">{money(item.total)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="small">
                  {[
                    ["Sub Total", money(order.subtotal)],
                    ...(order.discount ? [[`Discount${order.coupon ? ` (${order.coupon})` : ""}`, `−${money(order.discount)}`]] : []),
                    ["Shipping Charges", money(order.shipping)],
                    ["Tax", money(order.tax)],
                    ...(order.donation ? [["Donation", money(order.donation)]] : []),
                    ["Grand Total", money(order.total)],
                    ["Paid", money(paid - refunded)],
                    ["Amount Due", money(order.due)],
                  ].map(([label, value]) => (
                    <tr key={label} className={label === "Grand Total" ? "fw-bold" : undefined}>
                      <td colSpan={4} className="text-end">
                        {label}
                      </td>
                      <td className="text-end" data-testid={`total-${label}`}>
                        {value}
                      </td>
                    </tr>
                  ))}
                </tfoot>
              </table>
            </div>
          </div>
          <div className="card">
            <div className="card-header card-header-dark">Payments</div>
            <ul className="list-group list-group-flush small">
              {order.payments.length === 0 ? <li className="list-group-item text-body-secondary">No payments yet ({order.payment_method === "cod" ? "cash on delivery" : order.payment_method}).</li> : null}
              {order.payments.map((payment, index) => (
                <li key={index} className="list-group-item d-flex justify-content-between">
                  <span>
                    <span className="text-capitalize fw-semibold">{payment.gateway}</span> · {payment.reference} {payment.note ? `· ${payment.note}` : ""}
                    <div className="text-body-secondary">{formatDateTime(payment.at, site?.timezone)}</div>
                  </span>
                  <span>
                    <span className={`badge me-2 ${payment.status === "paid" ? "bg-success" : payment.status === "refunded" ? "bg-dark" : payment.status === "failed" ? "bg-danger" : "bg-secondary"}`}>{payment.status}</span>
                    {money(payment.amount ?? 0)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
          <div className="card">
            <div className="card-header card-header-dark">Order History</div>
            <ul className="list-group list-group-flush small">
              {[...order.history].reverse().map((step, index) => (
                <li key={index} className="list-group-item">
                  <span className="text-capitalize fw-semibold">{step.status}</span> · {formatDateTime(step.at, site?.timezone)} · {step.by}
                  {step.note ? <div className="text-body-secondary">{step.note}</div> : null}
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="col-lg-4 u-stack">
          <OrderPanel
            id={id}
            canUpdate={can(admin.access, "Order", "update")}
            status={order.status}
            nextStatuses={NEXT_STATUS[order.status].map((value) => ({ value, label: STATUS_LABEL[value] }))}
            due={order.due}
            refundable={Math.max(0, Math.round((paid - refunded) * 100) / 100)}
            symbol={symbol}
            notes={order.admin_notes ?? ""}
            tags={(order.tags ?? []).join(", ")}
            tracking={{ carrier: order.tracking?.carrier ?? "", number: order.tracking?.number ?? "", url: order.tracking?.url ?? "" }}
            wallet={order.customer ? await walletBalance(String(order.customer)) : null}
          />
          <div className="card">
            <div className="card-header card-header-dark">Customer</div>
            <div className="card-body small">
              {order.customer && can(admin.access, "Customer", "view") ? <Link href={`/admin/customers/${order.customer}`}>{order.billing?.name}</Link> : order.billing?.name}
              <div>{order.email}</div>
              <div>{order.phone}</div>
              {order.notes ? <div className="mt-2 fst-italic">“{order.notes}”</div> : null}
            </div>
          </div>
          <div className="card">
            <div className="card-header card-header-dark">Shipping Address</div>
            <div className="card-body">{address(order.shipping_address)}</div>
          </div>
          <div className="card">
            <div className="card-header card-header-dark">Billing Address</div>
            <div className="card-body">{address(order.billing)}</div>
          </div>
        </div>
      </div>
    </>
  );
}
