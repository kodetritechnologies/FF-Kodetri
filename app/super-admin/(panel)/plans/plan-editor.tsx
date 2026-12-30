"use client";

import Link from "next/link";
import { useState } from "react";
import {
  FieldNote,
  FormMessage,
  SubmitButton,
  keptChecked,
  keptValue,
  useFormAction,
} from "@/components/admin/form";
import type { WebsitePlanDTO } from "@/lib/platform/plans";
import { superSaveWebsitePlanAction } from "./actions";

export interface PlanCurrencyOption {
  code: string;
  name: string;
  symbol: string;
  isDefault: boolean;
}

export function PlanEditorCard({
  editing,
  currencies,
}: {
  editing: WebsitePlanDTO | null;
  currencies: PlanCurrencyOption[];
}) {
  const [state, action, fieldsKey, pending] = useFormAction(superSaveWebsitePlanAction);
  const errors = state.fieldErrors ?? {};
  const defaultCurrency =
    currencies.find((c) => c.isDefault)?.code ?? currencies[0]?.code ?? "INR";

  const [monthly, setMonthly] = useState(() =>
    keptValue(state, "monthly_price", editing ? String(editing.monthlyPrice) : "399"),
  );
  const [yearly, setYearly] = useState(() =>
    keptValue(state, "yearly_price", editing ? String(editing.yearlyPrice) : "3974"),
  );
  const [isCustom, setIsCustom] = useState(() =>
    keptChecked(state, "is_custom", editing?.isCustom ?? false),
  );

  const mNum = Number(monthly) || 0;
  const yNum = Number(yearly) || 0;
  const savingsPct =
    !isCustom && mNum * 12 > 0 && yNum < mNum * 12
      ? Math.round(((mNum * 12 - yNum) / (mNum * 12)) * 100)
      : 0;

  return (
    <div className="card">
      <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
        <span className="fw-semibold">
          {editing ? `Edit Plan: ${editing.name}` : "Create Website Plan"}
        </span>
        {editing ? (
          <Link href="/super-admin/plans" className="btn btn-outline-light btn-sm">
            Cancel Edit
          </Link>
        ) : null}
      </div>
      <div className="card-body">
        <form action={action} noValidate>
          <FormMessage state={state} />
          {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
          <div key={`${editing?.id ?? "new"}:${fieldsKey}`} className="u-stack">
            <div>
              <label htmlFor="plan-name" className="form-label small">
                Plan Name <span className="text-danger">*</span>
              </label>
              <input
                id="plan-name"
                name="name"
                className={`form-control form-control-sm ${errors.name ? "is-invalid" : ""}`}
                placeholder="e.g., Growth Store"
                maxLength={120}
                defaultValue={keptValue(state, "name", editing?.name ?? "")}
              />
              <FieldNote state={state} name="name" />
            </div>

            <div className="row g-2">
              <div className="col-sm-6">
                <label htmlFor="plan-slug" className="form-label small">
                  Slug
                </label>
                <input
                  id="plan-slug"
                  name="slug"
                  className={`form-control form-control-sm ${errors.slug ? "is-invalid" : ""}`}
                  placeholder="auto from name"
                  maxLength={120}
                  defaultValue={keptValue(state, "slug", editing?.slug ?? "")}
                />
                <FieldNote state={state} name="slug" />
              </div>
              <div className="col-sm-6">
                <label htmlFor="plan-badge" className="form-label small">
                  Badge Label
                </label>
                <input
                  id="plan-badge"
                  name="badge"
                  className={`form-control form-control-sm ${errors.badge ? "is-invalid" : ""}`}
                  placeholder="e.g., Most Popular"
                  maxLength={40}
                  defaultValue={keptValue(state, "badge", editing?.badge ?? "")}
                />
                <FieldNote state={state} name="badge" />
              </div>
            </div>

            <div>
              <label htmlFor="plan-tagline" className="form-label small">
                Short Description
              </label>
              <input
                id="plan-tagline"
                name="tagline"
                className={`form-control form-control-sm ${errors.tagline ? "is-invalid" : ""}`}
                placeholder="e.g., Everything needed to run and scale your online store"
                maxLength={240}
                defaultValue={keptValue(state, "tagline", editing?.tagline ?? "")}
              />
              <FieldNote state={state} name="tagline" />
            </div>

            <div className="row g-2">
              <div className="col-sm-4">
                <label htmlFor="plan-currency" className="form-label small">
                  Currency <span className="text-danger">*</span>
                </label>
                <select
                  id="plan-currency"
                  name="currency"
                  className={`form-select form-select-sm ${errors.currency ? "is-invalid" : ""}`}
                  defaultValue={keptValue(state, "currency", editing?.currency ?? defaultCurrency)}
                >
                  {currencies.map((cur) => (
                    <option key={cur.code} value={cur.code}>
                      {cur.code} ({cur.symbol})
                    </option>
                  ))}
                  {!currencies.some((c) => c.code === "INR") ? (
                    <option value="INR">INR (₹)</option>
                  ) : null}
                  {!currencies.some((c) => c.code === "USD") ? (
                    <option value="USD">USD ($)</option>
                  ) : null}
                </select>
                <FieldNote state={state} name="currency" />
              </div>
              <div className="col-sm-4">
                <label htmlFor="plan-monthly" className="form-label small">
                  Monthly Price <span className="text-danger">*</span>
                </label>
                <input
                  id="plan-monthly"
                  name="monthly_price"
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={isCustom}
                  className={`form-control form-control-sm ${errors.monthly_price ? "is-invalid" : ""}`}
                  value={isCustom ? "0" : monthly}
                  onChange={(event) => setMonthly(event.target.value)}
                />
                <FieldNote state={state} name="monthly_price" />
              </div>
              <div className="col-sm-4">
                <div className="d-flex justify-content-between align-items-center">
                  <label htmlFor="plan-yearly" className="form-label small mb-1">
                    Yearly Price <span className="text-danger">*</span>
                  </label>
                  {!isCustom && mNum > 0 ? (
                    <button
                      type="button"
                      className="btn btn-link btn-sm p-0 small text-decoration-none"
                      style={{ fontSize: "0.75rem" }}
                      onClick={() => setYearly(String(Math.round(mNum * 12 * 0.83)))}
                    >
                      Set 17% off
                    </button>
                  ) : null}
                </div>
                <input
                  id="plan-yearly"
                  name="yearly_price"
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={isCustom}
                  className={`form-control form-control-sm ${errors.yearly_price ? "is-invalid" : ""}`}
                  value={isCustom ? "0" : yearly}
                  onChange={(event) => setYearly(event.target.value)}
                />
                <FieldNote state={state} name="yearly_price" />
              </div>
            </div>
            {savingsPct > 0 ? (
              <div className="small text-success fw-medium">
                Yearly option saves {savingsPct}% compared to 12 monthly payments.
              </div>
            ) : null}

            <div className="row g-2">
              <div className="col-sm-6">
                <label htmlFor="plan-type" className="form-label small">
                  Applies To Website Type
                </label>
                <select
                  id="plan-type"
                  name="website_type"
                  className="form-select form-select-sm"
                  defaultValue={keptValue(state, "website_type", editing?.websiteType ?? "all")}
                >
                  <option value="all">All Websites</option>
                  <option value="ecommerce">E-commerce Only</option>
                  <option value="informative">Informative Only</option>
                </select>
              </div>
              <div className="col-sm-3">
                <label htmlFor="plan-trial" className="form-label small">
                  Trial Days
                </label>
                <input
                  id="plan-trial"
                  name="trial_days"
                  type="number"
                  min={0}
                  max={365}
                  className="form-control form-control-sm"
                  defaultValue={keptValue(
                    state,
                    "trial_days",
                    editing ? String(editing.trialDays) : "10",
                  )}
                />
              </div>
              <div className="col-sm-3">
                <label htmlFor="plan-order" className="form-label small">
                  Order
                </label>
                <input
                  id="plan-order"
                  name="sort_order"
                  type="number"
                  min={-999}
                  max={9999}
                  className="form-control form-control-sm"
                  defaultValue={keptValue(
                    state,
                    "sort_order",
                    editing ? String(editing.sortOrder) : "0",
                  )}
                />
              </div>
            </div>

            <div>
              <label htmlFor="plan-features" className="form-label small">
                Features (one per line)
              </label>
              <textarea
                id="plan-features"
                name="features"
                rows={4}
                className={`form-control form-control-sm ${errors.features ? "is-invalid" : ""}`}
                placeholder={"Custom domain connection\nUnlimited products & pages\nPriority WhatsApp support"}
                defaultValue={keptValue(
                  state,
                  "features",
                  editing ? editing.features.join("\n") : "",
                )}
              />
              <FieldNote state={state} name="features" />
            </div>

            <div className="d-flex flex-wrap gap-3">
              <div className="form-check form-switch">
                <input
                  type="checkbox"
                  role="switch"
                  className="form-check-input"
                  id="plan-popular"
                  name="is_popular"
                  defaultChecked={keptChecked(state, "is_popular", editing?.isPopular ?? false)}
                />
                <label className="form-check-label small" htmlFor="plan-popular">
                  Highlight as Popular
                </label>
              </div>
              <div className="form-check form-switch">
                <input
                  type="checkbox"
                  role="switch"
                  className="form-check-input"
                  id="plan-custom"
                  name="is_custom"
                  checked={isCustom}
                  onChange={(event) => setIsCustom(event.target.checked)}
                />
                <label className="form-check-label small" htmlFor="plan-custom">
                  Customised Quote Plan (Contact Us)
                </label>
              </div>
              <div className="form-check form-switch">
                <input
                  type="checkbox"
                  role="switch"
                  className="form-check-input"
                  id="plan-active"
                  name="is_active"
                  defaultChecked={keptChecked(state, "is_active", editing?.isActive ?? true)}
                />
                <label className="form-check-label small" htmlFor="plan-active">
                  Active (visible in Admin Panel)
                </label>
              </div>
            </div>

            <div className="d-flex gap-2 pt-2">
              <SubmitButton className="btn-sm">
                {pending ? "Saving..." : editing ? "Update Plan" : "Create Plan"}
              </SubmitButton>
              {editing ? (
                <Link href="/super-admin/plans" className="btn btn-outline-secondary btn-sm">
                  Cancel
                </Link>
              ) : null}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
