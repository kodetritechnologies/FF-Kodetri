import type { Metadata } from "next";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { getSite } from "@/lib/site";
import { Order } from "@/models/Order";
import { Review } from "@/models/Review";
import { AccountShell, requireCustomer } from "../shell";
import { ReviewForm } from "./review-form";

export const metadata: Metadata = { title: "My Product Reviews" };

export default async function ReviewsPage() {
  const customer = await requireCustomer("/account/reviews");
  const site = await getSite();
  const timeZone = site?.timezone ?? "UTC";

  await connectDb();

  // Find customer's purchased products from orders
  const orders = await Order.find({
    customer: customer.id,
    deleted_at: null,
  })
    .select("items")
    .lean();

  const productMap = new Map<string, string>();
  for (const ord of orders) {
    for (const it of ord.items || []) {
      if (it.product) {
        productMap.set(String(it.product), it.name);
      }
    }
  }

  const purchasedItems = Array.from(productMap.entries()).map(([id, name]) => ({
    id,
    name,
  }));

  // Fetch reviews submitted by this customer
  const reviews = await Review.find({
    customer: customer.id,
    deleted_at: null,
  })
    .sort({ created_at: -1 })
    .lean();

  return (
    <AccountShell title="My Product Reviews" active="/account/reviews" customer={customer}>
      <ReviewForm purchasedItems={purchasedItems} />

      <div className="card shadow-sm border-0">
        <div className="card-header bg-white py-3">
          <h2 className="h6 mb-0 fw-bold">Submitted Reviews</h2>
        </div>
        <div className="card-body p-0">
          {reviews.length === 0 ? (
            <div className="p-4 text-center text-body-secondary">
              <i className="bi bi-star display-6 text-muted mb-3 d-block" />
              <p className="mb-2 fw-semibold">No reviews submitted yet.</p>
              <p className="small text-muted mb-0">
                You haven&apos;t reviewed any products yet. Share your experience to help other shoppers!
              </p>
            </div>
          ) : (
            <div className="list-group list-group-flush">
              {reviews.map((rev) => (
                <div key={String(rev._id)} className="list-group-item p-3">
                  <div className="d-flex justify-content-between align-items-start mb-1">
                    <div>
                      {rev.product_name ? (
                        <h3 className="h6 mb-1 fw-bold text-primary">{rev.product_name}</h3>
                      ) : (
                        <h3 className="h6 mb-1 fw-bold">General Feedback</h3>
                      )}
                      <div className="text-warning small mb-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <i
                            key={star}
                            className={`bi bi-star${star <= rev.rating ? "-fill" : ""} me-1`}
                          />
                        ))}
                      </div>
                    </div>
                    <span className="small text-body-secondary">
                      {formatDateTime(rev.created_at, timeZone)}
                    </span>
                  </div>

                  {rev.title ? (
                    <div className="fw-semibold small text-dark mb-1">{rev.title}</div>
                  ) : null}

                  <p className="small text-body-secondary mb-0">{rev.comment}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AccountShell>
  );
}
