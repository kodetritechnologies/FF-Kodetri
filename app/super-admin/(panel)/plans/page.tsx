import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/admin/page-header";
import { InlineDeleteButton } from "@/components/platform/inline-delete-button";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import { timeAgo } from "@/lib/format";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { listPlatformCurrencies } from "@/lib/platform/masters";
import { listRecentPlatformSubscriptions, listWebsitePlans } from "@/lib/platform/plans";
import { requestNow } from "@/lib/site/now";
import { superDeleteWebsitePlanAction, superToggleWebsitePlanAction } from "./actions";
import { PlanEditorCard } from "./plan-editor";

export const metadata: Metadata = { title: "Website Plans" };
export const dynamic = "force-dynamic";

export default async function SuperAdminPlansPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; saved?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;

  const [plans, currencies, subscriptions] = await Promise.all([
    listWebsitePlans(),
    listPlatformCurrencies({ activeOnly: true }),
    listRecentPlatformSubscriptions(25),
  ]);

  const editing = params.edit ? plans.find((p) => p.id === params.edit) ?? null : null;
  const now = requestNow().getTime();

  return (
    <>
      <PageHeader
        title="Website Plans"
        description="Create Monthly & Yearly pricing plans displayed inside each Website Admin panel."
      />

      {params.saved === "created" || params.saved === "updated" ? (
        <AutoDismissAlert
          className="alert alert-success py-2 px-3 small"
          durationMs={2000}
          clearUrlParams
          resetKey={params.saved}
        >
          {params.saved === "updated"
            ? "Website plan updated successfully."
            : "Website plan created successfully."}
        </AutoDismissAlert>
      ) : null}

      <div className="row g-4 align-items-start mb-4">
        <div className="col-lg-5">
          <PlanEditorCard
            key={editing?.id ?? "new"}
            editing={editing}
            currencies={currencies.map((c) => ({
              code: c.code,
              name: c.name,
              symbol: c.symbol,
              isDefault: c.isDefault,
            }))}
          />
        </div>

        <div className="col-lg-7">
          <div className="card">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Configured Website Plans</span>
              <span className="badge bg-light text-dark">{plans.length}</span>
            </div>
            {plans.length === 0 ? (
              <div className="card-body text-center text-body-secondary py-5">
                No website plans created yet. Add your first Monthly / Yearly plan on the left.
              </div>
            ) : (
              <div className="table-responsive">
                <table className="table table-hover align-middle mb-0">
                  <thead>
                    <tr>
                      <th>Plan</th>
                      <th>Monthly</th>
                      <th>Yearly</th>
                      <th>Type</th>
                      <th>Status</th>
                      <th className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {plans.map((plan) => (
                      <tr
                        key={plan.id}
                        className={plan.id === params.edit ? "table-active" : undefined}
                      >
                        <td>
                          <div className="fw-semibold">
                            {plan.name}
                            {plan.isPopular ? (
                              <span className="badge bg-warning text-dark ms-2">Popular</span>
                            ) : null}
                            {plan.badge && !plan.isPopular ? (
                              <span className="badge bg-info text-dark ms-2">{plan.badge}</span>
                            ) : null}
                          </div>
                          {plan.tagline ? (
                            <div className="small text-body-secondary">{plan.tagline}</div>
                          ) : null}
                          {plan.features.length > 0 ? (
                            <div className="small text-body-secondary">
                              {plan.features.length} feature{plan.features.length === 1 ? "" : "s"}
                              {plan.trialDays > 0 ? ` · ${plan.trialDays}d trial` : ""}
                            </div>
                          ) : null}
                        </td>
                        <td className="fw-medium text-nowrap">
                          {plan.isCustom ? (
                            <span className="badge text-bg-light text-primary border">Custom</span>
                          ) : (
                            <>
                              {plan.currencySymbol}
                              {plan.monthlyPrice}
                              <span className="small text-body-secondary">/mo</span>
                            </>
                          )}
                        </td>
                        <td className="fw-medium text-nowrap">
                          {plan.isCustom ? (
                            <span className="small text-body-secondary">On Request</span>
                          ) : (
                            <>
                              {plan.currencySymbol}
                              {plan.yearlyPrice}
                              <span className="small text-body-secondary">/yr</span>
                              {plan.yearlySavingsPercent > 0 ? (
                                <div>
                                  <span className="badge text-bg-success">
                                    Save {plan.yearlySavingsPercent}%
                                  </span>
                                </div>
                              ) : null}
                            </>
                          )}
                        </td>
                        <td>
                          <span className="badge bg-light text-dark text-capitalize">
                            {plan.websiteType}
                          </span>
                        </td>
                        <td>
                          <span className={`badge bg-${plan.isActive ? "success" : "secondary"}`}>
                            {plan.isActive ? "Active" : "Hidden"}
                          </span>
                        </td>
                        <td className="text-end">
                          <div className="d-inline-flex flex-wrap justify-content-end gap-1">
                            <Link
                              href={`/super-admin/plans?edit=${plan.id}`}
                              className="btn btn-outline-primary btn-sm"
                            >
                              Edit
                            </Link>
                            <form action={superToggleWebsitePlanAction}>
                              <input type="hidden" name="id" value={plan.id} />
                              <input type="hidden" name="active" value={plan.isActive ? "0" : "1"} />
                              <button
                                type="submit"
                                className="btn btn-outline-secondary btn-sm"
                              >
                                {plan.isActive ? "Hide" : "Show"}
                              </button>
                            </form>
                            <InlineDeleteButton
                              id={plan.id}
                              ariaLabel={`Delete ${plan.name}`}
                              onDelete={superDeleteWebsitePlanAction}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-header card-header-primary d-flex justify-content-between align-items-center">
          <span className="fw-semibold">Recent Website Subscriptions</span>
          <span className="badge bg-light text-dark">{subscriptions.length}</span>
        </div>
        {subscriptions.length === 0 ? (
          <div className="card-body text-center text-body-secondary py-4">
            No website plan checkouts yet. When Website Admins subscribe from their Admin Panel,
            their Monthly / Yearly plan payments appear here.
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Website</th>
                  <th>Plan</th>
                  <th>Cycle</th>
                  <th>Amount</th>
                  <th>Gateway</th>
                  <th>Status</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {subscriptions.map((sub) => {
                  const statusBadge =
                    sub.status === "active"
                      ? "bg-success"
                      : sub.status === "failed" || sub.status === "cancelled"
                        ? "bg-danger"
                        : sub.status === "expired"
                          ? "bg-secondary"
                          : "bg-warning text-dark";
                  return (
                    <tr key={sub.id}>
                      <td>
                        <div className="fw-semibold">{sub.websiteName || "Website"}</div>
                        <div className="small text-body-secondary">{sub.adminEmail}</div>
                      </td>
                      <td>{sub.planName}</td>
                      <td>
                        <span className="badge bg-light text-dark text-capitalize">
                          {sub.billingCycle}
                        </span>
                      </td>
                      <td className="fw-semibold text-nowrap">
                        {sub.currencySymbol}
                        {sub.amount}
                      </td>
                      <td className="text-capitalize small">{sub.gateway}</td>
                      <td>
                        <span className={`badge ${statusBadge} text-capitalize`}>
                          {sub.status}
                        </span>
                      </td>
                      <td className="small text-body-secondary">
                        {timeAgo(sub.createdAt, now)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
