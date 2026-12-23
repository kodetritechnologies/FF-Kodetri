import type { Metadata } from "next";
import { money } from "@/components/store/money";
import { connectDb } from "@/lib/db";
import { getSite } from "@/lib/site";
import { Coupon } from "@/models/Coupon";
import { AccountShell, requireCustomer } from "../shell";
import { CopyCodeButton } from "./copy-button";

export const metadata: Metadata = {
  title: "My Coupons",
  robots: { index: false, follow: false },
};

function formatDiscount(type: string, value: number, symbol: string) {
  switch (type) {
    case "percentage":
      return `${value}% OFF`;
    case "fixed":
      return `${money(symbol, value)} OFF`;
    case "free_shipping":
      return "FREE SHIPPING";
    case "buy_x_get_y":
      return "BUY & GET OFFER";
    default:
      return `${value}% OFF`;
  }
}

export default async function CustomerCouponsPage() {
  const customer = await requireCustomer("/account/coupons");
  await connectDb();
  const site = await getSite();
  const symbol = site?.currency?.symbol || "₹";

  const now = new Date();
  const coupons = await Coupon.find({
    active: true,
    deleted_at: null,
    $and: [
      { $or: [{ starts_at: null }, { starts_at: { $lte: now } }] },
      { $or: [{ ends_at: null }, { ends_at: { $gte: now } }] },
      {
        $or: [
          { customers: { $size: 0 } },
          { customers: { $exists: false } },
          { customers: customer.id },
        ],
      },
    ],
  })
    .sort({ priority: -1, created_at: -1 })
    .limit(50)
    .lean();

  return (
    <AccountShell title="My Coupons" active="/account/coupons" customer={customer}>
      <h2 className="h5 mb-3">Available Coupons &amp; Offers</h2>

      {coupons.length === 0 ? (
        <div className="card text-center p-4">
          <div className="card-body">
            <i className="bi bi-ticket-perforated fs-1 text-body-secondary mb-2" aria-hidden="true" />
            <h3 className="h6">No active coupons</h3>
            <p className="text-body-secondary small mb-0">
              There are currently no discount coupons available for your account. Check back soon for new offers!
            </p>
          </div>
        </div>
      ) : (
        <div className="row g-3">
          {coupons.map((c) => {
            const discountLabel = formatDiscount(c.type, c.value, symbol);
            return (
              <div key={String(c._id)} className="col-md-6">
                <div className="card border-primary-subtle h-100 shadow-sm">
                  <div className="card-body d-flex flex-column justify-content-between">
                    <div>
                      <div className="d-flex justify-content-between align-items-start mb-2">
                        <span className="badge bg-primary fs-6">{discountLabel}</span>
                        {c.auto_apply ? (
                          <span className="badge bg-success-subtle text-success border border-success-subtle">
                            Auto Applied
                          </span>
                        ) : null}
                      </div>

                      <div className="d-flex align-items-center gap-2 my-2">
                        <code className="fs-5 fw-bold text-dark px-2 py-1 bg-light border rounded">
                          {c.code}
                        </code>
                        {!c.auto_apply ? <CopyCodeButton code={c.code} /> : null}
                      </div>

                      {c.description ? (
                        <p className="small text-body-secondary mb-2">{c.description}</p>
                      ) : null}

                      <ul className="list-unstyled small text-body-secondary mb-0">
                        {c.min_subtotal > 0 ? (
                          <li>
                            <i className="bi bi-info-circle me-1" />
                            Min. purchase: {money(symbol, c.min_subtotal)}
                          </li>
                        ) : null}
                        {c.max_discount ? (
                          <li>
                            <i className="bi bi-arrow-down-circle me-1" />
                            Max. discount: {money(symbol, c.max_discount)}
                          </li>
                        ) : null}
                        {c.first_order_only ? (
                          <li>
                            <i className="bi bi-person-check me-1" />
                            Valid on first order only
                          </li>
                        ) : null}
                        {c.ends_at ? (
                          <li>
                            <i className="bi bi-clock me-1" />
                            Expires:{" "}
                            {new Date(c.ends_at).toLocaleDateString("en-GB", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </li>
                        ) : (
                          <li>
                            <i className="bi bi-infinity me-1" />
                            No expiration date
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </AccountShell>
  );
}
