"use client";

import Link from "next/link";
import { useState } from "react";

export interface VyapaarPlanItem {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  badge: string;
  currencySymbol: string;
  monthlyPrice: number;
  yearlyPrice: number;
  trialDays: number;
  isPopular: boolean;
  isCustom: boolean;
  features: string[];
  websiteType: string;
}

const COMPARISON_ROWS: Array<{
  feature: string;
  informative: string;
  ecommerce: string;
  custom: string;
}> = [
  {
    feature: "Best suited for",
    informative: "Hospitals, Clinics, Gyms, Travel & Service Sites",
    ecommerce: "Grocery, Kirana, Medical & Fashion Stores",
    custom: "Multi-branch businesses & custom software",
  },
  {
    feature: "Free trial",
    informative: "10-Day Free Trial",
    ecommerce: "10-Day Free Trial",
    custom: "Scoped demo & proposal",
  },
  {
    feature: "Monthly billing",
    informative: "₹399 / month",
    ecommerce: "₹499 / month",
    custom: "Custom quote",
  },
  {
    feature: "Yearly billing (Save 17%)",
    informative: "₹3,974 / year (₹331/mo)",
    ecommerce: "₹4,970 / year (₹414/mo)",
    custom: "Custom agreement",
  },
  {
    feature: "Website pages & visual editor",
    informative: "Included",
    ecommerce: "Included",
    custom: "Included + custom layouts",
  },
  {
    feature: "Custom domain & SSL",
    informative: "Free subdomain + own domain",
    ecommerce: "Free subdomain + own domain",
    custom: "Custom domain + dedicated setup",
  },
  {
    feature: "Products, cart & order checkout",
    informative: "Lead & inquiry forms",
    ecommerce: "Full catalog, variants, cart & orders",
    custom: "Custom checkout & ERP sync",
  },
  {
    feature: "Payments & Cash on Delivery",
    informative: "Admin settings ready",
    ecommerce: "Razorpay, Stripe, PhonePe, Paytm, PayPal & COD",
    custom: "All gateways + custom workflows",
  },
  {
    feature: "Admin OTP login & email SMTP",
    informative: "Included",
    ecommerce: "Included (+ shopper OTP portal)",
    custom: "Included + custom alerts",
  },
  {
    feature: "Android app & custom modules",
    informative: "Custom fields & module builder",
    ecommerce: "Coupons, inventory & warehouses",
    custom: "Dedicated Android app & REST APIs",
  },
];

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function PricingPlansClient({
  plans,
  showComparison = false,
}: {
  plans: VyapaarPlanItem[];
  showComparison?: boolean;
}) {
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");

  return (
    <>
      <div style={{ textAlign: "center", marginBottom: 32 }}>
        <div className="vy-billing-toggle" role="group" aria-label="Choose billing cycle">
          <button
            type="button"
            className={`vy-billing-btn ${cycle === "monthly" ? "is-active" : ""}`}
            aria-pressed={cycle === "monthly"}
            onClick={() => setCycle("monthly")}
          >
            Monthly
          </button>
          <button
            type="button"
            className={`vy-billing-btn ${cycle === "yearly" ? "is-active" : ""}`}
            aria-pressed={cycle === "yearly"}
            onClick={() => setCycle("yearly")}
          >
            Yearly <span className="vy-save-pill">Save 17%</span>
          </button>
        </div>
      </div>

      <div className="vy-grid-3">
        {plans.map((plan) => {
          const yearlyMonthlyEq = plan.yearlyPrice > 0 ? Math.round(plan.yearlyPrice / 12) : 0;
          const href = plan.isCustom
            ? "/contact?plan=custom"
            : `/admin/register?plan=${encodeURIComponent(plan.slug)}`;

          return (
            <article
              key={plan.id}
              className={`vy-plan-card ${plan.isPopular ? "is-popular" : ""}`}
            >
              <div className="vy-plan-card__head">
                <h3 style={{ margin: 0, fontSize: "1.25rem" }}>{plan.name}</h3>
                {plan.badge ? <span className="vy-plan-card__badge">{plan.badge}</span> : null}
              </div>

              <p style={{ fontSize: "0.94rem", color: "#334155", margin: 0 }}>{plan.tagline}</p>

              <div className="vy-plan-card__price">
                {plan.isCustom ? (
                  <>
                    <div>
                      <span className="vy-plan-card__amount">Custom</span>
                      <span className="vy-plan-card__period">On Request</span>
                    </div>
                    <div className="vy-plan-card__note">Quoted for your business scope</div>
                  </>
                ) : cycle === "yearly" ? (
                  <>
                    <div>
                      <span className="vy-plan-card__amount">
                        {plan.currencySymbol}
                        {plan.yearlyPrice}
                      </span>
                      <span className="vy-plan-card__period">/year</span>
                    </div>
                    <div className="vy-plan-card__note">
                      <span className="vy-save-pill" style={{ marginRight: 6 }}>
                        Save 17%
                      </span>
                      {plan.currencySymbol}
                      {yearlyMonthlyEq}/mo billed yearly
                      {plan.trialDays > 0 ? ` · ${plan.trialDays}-day free trial` : ""}
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <span className="vy-plan-card__amount">
                        {plan.currencySymbol}
                        {plan.monthlyPrice}
                      </span>
                      <span className="vy-plan-card__period">/month</span>
                    </div>
                    <div className="vy-plan-card__note">
                      Billed monthly · Cancel anytime
                      {plan.trialDays > 0 ? ` · ${plan.trialDays}-day free trial` : ""}
                    </div>
                  </>
                )}
              </div>

              <ul className="vy-plan-features">
                {plan.features.map((feat) => (
                  <li key={feat}>
                    <CheckIcon />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>

              <Link
                href={href}
                className={`vy-btn vy-btn--block ${plan.isPopular ? "vy-btn--primary" : "vy-btn--outline"}`}
              >
                {plan.isCustom
                  ? "Request Custom Quote"
                  : plan.trialDays > 0
                    ? `Try ${plan.trialDays} Days Free`
                    : "Choose Plan"}
              </Link>
            </article>
          );
        })}
      </div>

      {showComparison ? (
        <div style={{ marginTop: 48 }}>
          <div className="vy-section-head vy-section-head--center">
            <h2>Compare All Plan Features Side by Side</h2>
            <p>Check what is included in Business Websites, E-Commerce Stores, and Custom Plans.</p>
          </div>

          <div className="vy-compare-wrap">
            <table className="vy-compare">
              <thead>
                <tr>
                  <th scope="col">Feature</th>
                  <th scope="col">Informative &amp; Business (₹399/mo)</th>
                  <th scope="col">E-Commerce Store (₹499/mo)</th>
                  <th scope="col">Custom &amp; Enterprise</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <th scope="row">{row.feature}</th>
                    <td>{row.informative}</td>
                    <td>{row.ecommerce}</td>
                    <td>{row.custom}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div style={{ textAlign: "center", marginTop: 24 }}>
          <Link href="/pricing" className="vy-link">
            Compare all plan features side by side →
          </Link>
        </div>
      )}
    </>
  );
}
