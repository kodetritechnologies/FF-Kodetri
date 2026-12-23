"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { saveCouponAction } from "./actions";
import { CustomerPicker } from "./customer-picker";

export interface CouponValues {
  id?: string;
  code: string;
  description: string;
  type: string;
  value: string;
  maxDiscount: string;
  minSubtotal: string;
  startsAt: string;
  endsAt: string;
  usageLimit: string;
  perCustomer: string;
  firstOrder: boolean;
  products: string[];
  categories: string[];
  active: boolean;
  used: number;
  customers: Array<{ id: string; name: string; email: string }>;
  buyQty: string;
  getQty: string;
  getPercent: string;
  autoApply: boolean;
  stackable: boolean;
  priority: string;
}

/** A code that is easy to read out: no 0/O or 1/I. */
function randomCode(): string {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => letters[byte % letters.length]).join("");
}

export function CouponForm({ values, products, categories }: { values: CouponValues; products: Array<{ id: string; name: string }>; categories: Array<{ id: string; name: string }> }) {
  const [state, action, fieldsKey] = useFormAction(saveCouponAction);
  const errors = state.fieldErrors ?? {};
  const kept = (name: string, fallback: string) => keptValue(state, name, fallback);
  const [type, setType] = useState(values.type);
  const codeBox = useRef<HTMLInputElement>(null);
  const field = (name: string, label: string, fallback: string, props: Record<string, unknown> = {}, hint?: string) => (
    <div>
      <label htmlFor={`cp-${name}`} className="form-label">
        {label}
      </label>
      <input id={`cp-${name}`} name={name} className={`form-control ${errors[name] ? "is-invalid" : ""}`} defaultValue={kept(name, fallback)} {...props} />
      <FieldNote state={state} name={name} hint={hint} />
    </div>
  );
  return (
    <form action={action} noValidate key={fieldsKey}>
      <FormMessage state={state} />
      {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
      <div className="row g-3">
        <div className="col-lg-8">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Coupon</div>
            <div className="card-body row g-3">
              <div className="col-md-6">
                <label htmlFor="cp-code" className="form-label">
                  Coupon Code *
                </label>
                <div className="input-group">
                  <input ref={codeBox} id="cp-code" name="code" className={`form-control ${errors.code ? "is-invalid" : ""}`} defaultValue={kept("code", values.code)} placeholder="e.g. SAVE20" style={{ textTransform: "uppercase" }} />
                  <button type="button" className="btn btn-outline-secondary" title="Make a random code" onClick={() => codeBox.current && (codeBox.current.value = randomCode())}>
                    <i className="bi bi-shuffle me-1" aria-hidden="true" />
                    Generate
                  </button>
                </div>
                <FieldNote state={state} name="code" hint="Customers type this at checkout." />
              </div>
              <div className="col-md-6">
                <label htmlFor="cp-type" className="form-label">
                  Discount Type
                </label>
                <select id="cp-type" name="type" className="form-select" defaultValue={kept("type", values.type)} onChange={(event) => setType(event.target.value)}>
                  <option value="percentage">Percentage off</option>
                  <option value="fixed">Flat amount off</option>
                  <option value="free_shipping">Free shipping</option>
                  <option value="buy_x_get_y">Buy X Get Y</option>
                </select>
              </div>
              {type === "buy_x_get_y" ? (
                <>
                  <div className="col-md-4">{field("buy_qty", "Buy (items) *", values.buyQty, { type: "number", min: 1, step: 1 })}</div>
                  <div className="col-md-4">{field("get_qty", "Get (items) *", values.getQty, { type: "number", min: 1, step: 1 })}</div>
                  <div className="col-md-4">{field("get_percent", "Off on those (%) *", values.getPercent, { type: "number", min: 1, max: 100 }, "100 = free")}</div>
                  <div className="col-md-6">{field("max_discount", "Maximum discount", values.maxDiscount, { type: "number", min: 0, step: "0.01" }, "Empty: no limit.")}</div>
                  <div className="col-12 small text-body-secondary">For every Buy + Get items in the cart (of the products below), the cheapest Get items are discounted.</div>
                </>
              ) : null}
              {type !== "free_shipping" && type !== "buy_x_get_y" ? <div className="col-md-6">{field("value", type === "percentage" ? "Discount (%) *" : "Discount amount *", values.value, { type: "number", min: 0, step: "0.01" })}</div> : null}
              {type === "percentage" ? <div className="col-md-6">{field("max_discount", "Maximum discount", values.maxDiscount, { type: "number", min: 0, step: "0.01" }, "Empty: no limit.")}</div> : null}
              <div className="col-12">{field("description", "Description (for the team)", values.description, { maxLength: 300 })}</div>
            </div>
          </div>
          <div className="card mb-3">
            <div className="card-header card-header-dark">Applies to</div>
            <div className="card-body row g-3">
              <div className="col-md-6">
                <label htmlFor="cp-products" className="form-label">
                  Products
                </label>
                <select id="cp-products" name="products" multiple size={6} className="form-select" defaultValue={values.products}>
                  {products.map((product) => (
                    <option key={product.id} value={product.id}>
                      {product.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-md-6">
                <label htmlFor="cp-categories" className="form-label">
                  Product categories
                </label>
                <select id="cp-categories" name="categories" multiple size={6} className="form-select" defaultValue={values.categories}>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-12 small text-body-secondary">Leave both empty to apply to the whole cart. Ctrl/Cmd-click selects several.</div>
              <div className="col-12">
                <div className="form-label">Restrict to Customers</div>
                <CustomerPicker initial={values.customers} />
              </div>
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Limits</div>
            <div className="card-body u-stack">
              {field("min_subtotal", "Minimum order amount", values.minSubtotal, { type: "number", min: 0, step: "0.01" }, "0 = no minimum")}
              {field("usage_limit", "Max Usage (Total)", values.usageLimit, { type: "number", min: 0 }, "0 = unlimited")}
              {field("per_customer_limit", "Max Usage (Per Customer)", values.perCustomer, { type: "number", min: 0 }, "0 = unlimited")}
              <div className="form-check">
                <input id="cp-first" name="first_order_only" type="checkbox" className="form-check-input" defaultChecked={keptChecked(state, "first_order_only", values.firstOrder)} />
                <label htmlFor="cp-first" className="form-check-label">
                  First order only
                </label>
              </div>
              {values.id ? <div className="small text-body-secondary">Used {values.used} time(s).</div> : null}
            </div>
          </div>
          <div className="card mb-3">
            <div className="card-header card-header-dark">Offer</div>
            <div className="card-body u-stack">
              <div className="form-check form-switch">
                <input id="cp-auto" name="auto_apply" type="checkbox" className="form-check-input" defaultChecked={keptChecked(state, "auto_apply", values.autoApply)} />
                <label htmlFor="cp-auto" className="form-check-label">
                  Auto apply
                </label>
                <div className="form-text mt-0">Applied in the cart by itself when it fits; no code needed.</div>
              </div>
              <div className="form-check form-switch">
                <input id="cp-stack" name="stackable" type="checkbox" className="form-check-input" defaultChecked={keptChecked(state, "stackable", values.stackable)} />
                <label htmlFor="cp-stack" className="form-check-label">
                  Stackable
                </label>
                <div className="form-text mt-0">Can be used together with other stackable coupons.</div>
              </div>
              {field("priority", "Priority", values.priority, { type: "number", step: 1 }, "When several automatic coupons fit, the higher number goes first.")}
            </div>
          </div>
          <div className="card mb-3">
            <div className="card-header card-header-dark">Active dates</div>
            <div className="card-body u-stack">
              {field("starts_at", "Start date", values.startsAt, { type: "date" })}
              {field("ends_at", "End date", values.endsAt, { type: "date" }, "Empty: no end. The coupon works until the end of this day.")}
              <div className="form-check form-switch">
                <input id="cp-active" name="active" type="checkbox" className="form-check-input" defaultChecked={keptChecked(state, "active", values.active)} />
                <label htmlFor="cp-active" className="form-check-label">
                  Active
                </label>
              </div>
              <div className="d-flex gap-2">
                <SubmitButton>{values.id ? "Update" : "Create"}</SubmitButton>
                <Link href="/admin/coupons" className="btn btn-secondary text-white">
                  Cancel
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
