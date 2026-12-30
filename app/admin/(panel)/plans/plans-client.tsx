"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { WebsitePlanDTO, WebsiteSubscriptionDTO } from "@/lib/platform/plans";
import type { OnlineGateway } from "@/lib/store/gateways";
import type { BillingCycle } from "@/models/WebsiteSubscription";
import {
  startAdminPlanSubscriptionAction,
  verifyAdminPlanRazorpayAction,
} from "./actions";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (response: unknown) => void) => void;
    };
  }
}

function loadRazorpay(): Promise<void> {
  if (typeof window !== "undefined" && window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Razorpay checkout script failed to load."));
    document.head.appendChild(script);
  });
}

export function AdminPlansView({
  siteName,
  plans,
  activeSub,
  history,
  gateways,
  readOnly,
}: {
  siteName: string;
  plans: WebsitePlanDTO[];
  activeSub: WebsiteSubscriptionDTO | null;
  history: WebsiteSubscriptionDTO[];
  gateways: Array<{ id: OnlineGateway; name: string }>;
  readOnly: boolean;
}) {
  const router = useRouter();
  const [cycle, setCycle] = useState<BillingCycle>(activeSub?.billingCycle ?? "monthly");
  const [selectedGateway, setSelectedGateway] = useState<OnlineGateway | "">(
    gateways[0]?.id ?? "",
  );
  const [busyPlanId, setBusyPlanId] = useState("");
  const [message, setMessage] = useState<{ kind: "success" | "danger"; text: string } | null>(null);

  const maxSavings = plans.reduce((best, p) => Math.max(best, p.yearlySavingsPercent), 0);

  async function subscribe(plan: WebsitePlanDTO, options?: { startTrial?: boolean }) {
    setBusyPlanId(plan.id);
    setMessage(null);

    const result = await startAdminPlanSubscriptionAction({
      planId: plan.id,
      billingCycle: cycle,
      gateway: selectedGateway || undefined,
      startTrial: options?.startTrial,
    }).catch(() => ({ ok: false as const, message: "Could not reach server. Try again." }));

    if (!result.ok) {
      setBusyPlanId("");
      setMessage({ kind: "danger", text: result.message });
      return;
    }

    if (result.kind === "activated") {
      setBusyPlanId("");
      setMessage({ kind: "success", text: result.message });
      router.refresh();
      return;
    }

    const payment = result.payment;
    if (payment.kind === "redirect") {
      window.location.assign(payment.url);
      return;
    }

    try {
      await loadRazorpay();
      const popup = new window.Razorpay!({
        key: payment.key,
        order_id: payment.orderId,
        amount: payment.amount,
        currency: payment.currency,
        name: siteName || "Website Plan",
        description: `${plan.name} (${cycle})`,
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const check = await verifyAdminPlanRazorpayAction(result.subscriptionId, response);
          setBusyPlanId("");
          if (check.ok) {
            setMessage({
              kind: "success",
              text: `${plan.name} (${cycle}) plan activated!`,
            });
            router.refresh();
          } else {
            setMessage({
              kind: "danger",
              text: check.message || "Payment verification failed.",
            });
          }
        },
        modal: {
          ondismiss: () => {
            setBusyPlanId("");
            setMessage({ kind: "danger", text: "Payment checkout was cancelled." });
          },
        },
      });
      popup.open();
    } catch {
      setBusyPlanId("");
      setMessage({ kind: "danger", text: "Could not open Razorpay payment popup." });
    }
  }

  return (
    <div className="u-stack">
      {message ? (
        <div
          className={`alert alert-${message.kind} alert-dismissible fade show`}
          role={message.kind === "danger" ? "alert" : "status"}
        >
          {message.text}
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => setMessage(null)}
          />
        </div>
      ) : null}

      <div className="card">
        <div className="card-header card-header-primary d-flex flex-wrap justify-content-between align-items-center gap-2">
          <span className="fw-semibold">Current Subscription — {siteName}</span>
          <span className={`badge ${activeSub ? "bg-light text-dark" : "bg-warning text-dark"}`}>
            {activeSub ? `${activeSub.planName} (${activeSub.billingCycle})` : "No Active Plan"}
          </span>
        </div>
        <div className="card-body d-flex flex-wrap justify-content-between align-items-center gap-3">
          {activeSub ? (
            <div>
              <div className="fw-semibold fs-5">
                {activeSub.planName}{" "}
                <span className="badge bg-success text-capitalize ms-1">Active</span>
              </div>
              <div className="small text-body-secondary mt-1">
                Billing Cycle:{" "}
                <strong className="text-capitalize">{activeSub.billingCycle}</strong> · Amount:{" "}
                <strong>
                  {activeSub.currencySymbol}
                  {activeSub.amount}
                </strong>{" "}
                · Gateway: <strong className="text-capitalize">{activeSub.gateway}</strong>
                {activeSub.expiresAt ? (
                  <>
                    {" "}
                    · Valid until{" "}
                    <strong>{new Date(activeSub.expiresAt).toLocaleDateString()}</strong>
                  </>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="text-body-secondary small">
              Choose a Monthly or Yearly plan below to activate a paid subscription for{" "}
              <strong>{siteName}</strong>.
            </div>
          )}

          {gateways.length > 0 ? (
            <div className="d-flex align-items-center gap-2">
              <label htmlFor="admin-plan-gateway" className="small text-body-secondary text-nowrap mb-0">
                Pay via:
              </label>
              <select
                id="admin-plan-gateway"
                className="form-select form-select-sm"
                style={{ minWidth: 150 }}
                value={selectedGateway}
                onChange={(event) => setSelectedGateway(event.target.value as OnlineGateway)}
              >
                {gateways.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>
      </div>

      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
        <div className="btn-group" role="group" aria-label="Billing cycle toggle">
          <button
            type="button"
            className={`btn ${cycle === "monthly" ? "btn-primary" : "btn-outline-primary"}`}
            onClick={() => setCycle("monthly")}
          >
            Monthly
          </button>
          <button
            type="button"
            className={`btn ${cycle === "yearly" ? "btn-primary" : "btn-outline-primary"}`}
            onClick={() => setCycle("yearly")}
          >
            Yearly
            {maxSavings > 0 ? (
              <span className="badge text-bg-warning text-dark ms-2">Save up to {maxSavings}%</span>
            ) : null}
          </button>
        </div>
        {gateways.length === 0 ? (
          <span className="small text-body-secondary">
            Paid checkout requires an online gateway enabled in Super Admin → Payment Gateways.
          </span>
        ) : null}
      </div>

      {plans.length === 0 ? (
        <div className="card">
          <div className="card-body text-center text-body-secondary py-5">
            No website plans have been published by Super Admin yet.
          </div>
        </div>
      ) : (
        <div className="row g-4">
          {plans.map((plan) => {
            const price = cycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;
            const isCurrent =
              activeSub?.planId === plan.id && activeSub?.billingCycle === cycle;
            const monthlyEquivalent =
              cycle === "yearly" && plan.yearlyPrice > 0
                ? (plan.yearlyPrice / 12).toFixed(0)
                : null;
            const isBusy = busyPlanId === plan.id;

            return (
              <div key={plan.id} className="col-md-6 col-xl-4">
                <div
                  className={`card h-100 ${plan.isPopular ? "border-primary shadow-sm" : ""}`}
                >
                  <div
                    className={`card-header d-flex justify-content-between align-items-center ${
                      plan.isPopular ? "card-header-primary" : ""
                    }`}
                  >
                    <span className="fw-semibold fs-6">{plan.name}</span>
                    {plan.badge || plan.isPopular ? (
                      <span
                        className={`badge ${
                          plan.isPopular ? "bg-light text-dark" : "bg-primary"
                        }`}
                      >
                        {plan.badge || "Popular"}
                      </span>
                    ) : null}
                  </div>
                  <div className="card-body d-flex flex-column">
                    {plan.tagline ? (
                      <p className="small text-body-secondary mb-3">{plan.tagline}</p>
                    ) : null}

                    <div className="mb-3">
                      {plan.isCustom ? (
                        <>
                          <span className="fs-2 fw-bold text-primary">Custom Quote</span>
                          <div className="small text-body-secondary mt-1">
                            Tailored features, custom modules, mobile apps &amp; dedicated support.
                          </div>
                        </>
                      ) : (
                        <>
                          <span className="display-6 fw-bold">
                            {plan.currencySymbol}
                            {price}
                          </span>
                          <span className="text-body-secondary ms-1">
                            /{cycle === "yearly" ? "year" : "month"}
                          </span>
                          {cycle === "yearly" && plan.yearlySavingsPercent > 0 ? (
                            <div className="small text-success fw-medium mt-1">
                              Save {plan.yearlySavingsPercent}%
                              {monthlyEquivalent
                                ? ` (~${plan.currencySymbol}${monthlyEquivalent}/mo)`
                                : ""}
                            </div>
                          ) : null}
                          {plan.trialDays > 0 ? (
                            <div className="small text-primary mt-1">
                              Includes {plan.trialDays}-day free trial
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>

                    {plan.features.length > 0 ? (
                      <ul className="list-unstyled u-stack mb-4 flex-grow-1">
                        {plan.features.map((feat, idx) => (
                          <li key={idx} className="d-flex align-items-start gap-2 small">
                            <i
                              className="bi bi-check-circle-fill text-success flex-shrink-0 mt-1"
                              aria-hidden="true"
                            />
                            <span>{feat}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="flex-grow-1" />
                    )}

                    <div className="mt-auto pt-2">
                      {isCurrent && activeSub?.gateway !== "trial" ? (
                        <button type="button" className="btn btn-outline-success w-100" disabled>
                          <i className="bi bi-check2-circle me-1" aria-hidden="true" />
                          Current Plan
                        </button>
                      ) : plan.isCustom ? (
                        <a
                          href="mailto:info@kodetri.com?subject=Custom%20Website%20%26%20App%20Plan%20Inquiry"
                          className="btn btn-outline-primary w-100"
                        >
                          Contact Us for Custom Plan →
                        </a>
                      ) : (
                        <div className="d-grid gap-2">
                          {history.length === 0 && plan.trialDays > 0 ? (
                            <button
                              type="button"
                              className="btn btn-success text-white w-100"
                              disabled={readOnly || Boolean(busyPlanId)}
                              onClick={() => void subscribe(plan, { startTrial: true })}
                            >
                              {isBusy
                                ? "Activating..."
                                : `Start ${plan.trialDays}-Day Free Trial`}
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className={`btn w-100 ${plan.isPopular ? "btn-primary" : "btn-outline-primary"}`}
                            disabled={
                              readOnly ||
                              Boolean(busyPlanId) ||
                              (price > 0 && gateways.length === 0)
                            }
                            onClick={() => void subscribe(plan)}
                          >
                            {isBusy
                              ? "Processing..."
                              : price <= 0
                                ? `Activate Free (${cycle})`
                                : `${
                                    activeSub?.gateway === "trial" && activeSub?.planId === plan.id
                                      ? "Upgrade"
                                      : "Choose"
                                  } ${plan.name} — ${plan.currencySymbol}${price}/${
                                    cycle === "yearly" ? "yr" : "mo"
                                  }`}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {history.length > 0 ? (
        <div className="card">
          <div className="card-header fw-semibold">Billing History</div>
          <div className="table-responsive">
            <table className="table table-hover align-middle mb-0">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Plan</th>
                  <th>Cycle</th>
                  <th>Amount</th>
                  <th>Gateway</th>
                  <th>Status</th>
                  <th>Valid Until</th>
                </tr>
              </thead>
              <tbody>
                {history.map((item) => (
                  <tr key={item.id}>
                    <td className="small text-body-secondary">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </td>
                    <td className="fw-medium">{item.planName}</td>
                    <td className="text-capitalize small">{item.billingCycle}</td>
                    <td className="fw-semibold text-nowrap">
                      {item.currencySymbol}
                      {item.amount}
                    </td>
                    <td className="text-capitalize small">{item.gateway}</td>
                    <td>
                      <span
                        className={`badge text-capitalize ${
                          item.status === "active"
                            ? "bg-success"
                            : item.status === "failed" || item.status === "cancelled"
                              ? "bg-danger"
                              : item.status === "expired"
                                ? "bg-secondary"
                                : "bg-warning text-dark"
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="small text-body-secondary">
                      {item.expiresAt ? new Date(item.expiresAt).toLocaleDateString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
