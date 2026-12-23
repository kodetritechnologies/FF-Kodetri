import type { Metadata } from "next";
import { connectDb } from "@/lib/db";
import { downloadState } from "@/lib/store/downloads";
import { Order } from "@/models/Order";
import { AccountShell, requireCustomer } from "../shell";

export const metadata: Metadata = { title: "Downloads", robots: { index: false, follow: false } };

export default async function DownloadsPage() {
  const customer = await requireCustomer("/account/downloads");
  await connectDb();
  const orders = await Order.find({ customer: customer.id, deleted_at: null, payment_status: "paid", "items.digital": true }).sort({ created_at: -1 }).limit(100).lean();
  const rows = [];
  for (const order of orders) for (const item of order.items.filter((line) => line.digital && line.product)) rows.push({ order: order.number, product: String(item.product), name: item.name, ...(await downloadState(order, String(item.product))) });
  return (
    <AccountShell title="Downloads" active="/account/downloads" customer={customer}>
      {rows.length === 0 ? (
        <p className="text-body-secondary">Files you buy appear here once the order is paid.</p>
      ) : (
        <div className="list-group">
          {rows.map((row) => (
            <div key={`${row.order}-${row.product}`} className="list-group-item d-flex flex-wrap justify-content-between align-items-center gap-2" data-testid="download-row">
              <div>
                <div className="fw-semibold">{row.name}</div>
                <div className="small text-body-secondary">
                  Order #{row.order} · {row.limit === null ? "Unlimited downloads" : `${row.left} of ${row.limit} downloads left`}
                  {row.expires ? ` · until ${row.expires.toLocaleDateString("en-GB")}` : ""}
                </div>
              </div>
              {row.allowed ? (
                <a className="btn btn-sm btn-primary" href={`/account/downloads/${encodeURIComponent(row.order)}/${row.product}`}>
                  <i className="bi bi-download me-1" aria-hidden="true" />
                  Download
                </a>
              ) : (
                <span className="badge bg-secondary">{row.reason}</span>
              )}
            </div>
          ))}
        </div>
      )}
    </AccountShell>
  );
}
