"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import Swal from "sweetalert2";
import { FilePickerModal } from "@/components/admin/image-field";
import {
  AUTH_PROVIDERS,
  LOGO_FIELDS,
  ORDER_NO_FORMATS,
  type LogoKey,
  type ShippingRange,
  type TaxRule,
  type WebsiteSettings,
} from "@/lib/website-settings-def";
import { saveWebsiteCardAction } from "../actions";

type Errors = Record<string, string>;
type Save = (card: string, values: Record<string, unknown>) => Promise<Errors>;
type Access = { canUpload: boolean; canDelete: boolean; siteUrl: string };

/** One settings card with its own save button. */
function Card({
  title,
  help,
  width = "col-md-4",
  button,
  onSave,
  readOnly,
  footer,
  headerExtra,
  children,
}: {
  title: string;
  help?: string;
  width?: string;
  button: string;
  onSave: () => Promise<void>;
  readOnly: boolean;
  footer?: ReactNode;
  headerExtra?: ReactNode;
  children: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  return (
    <div className={width}>
      <form
        className="card h-100"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault();
          setSaving(true);
          await onSave();
          setSaving(false);
        }}
      >
        <div className="card-header d-flex justify-content-between align-items-center">
          <h6 className="card-title mb-0 py-1">
            {title}
            {help ? (
              <i
                className="bi bi-question-circle text-body-secondary ms-1"
                title={help}
                aria-label={help}
              />
            ) : null}
          </h6>
          {headerExtra}
        </div>
        <fieldset className="card-body" disabled={readOnly}>
          {children}
        </fieldset>
        {!readOnly ? (
          <div className="card-footer text-end">
            {footer}
            <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
              {saving ? (
                <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" />
              ) : null}
              {button}
            </button>
          </div>
        ) : null}
      </form>
    </div>
  );
}

function Note({ errors, name }: { errors: Errors; name: string }) {
  return errors[name] ? <div className="invalid-feedback d-block">{errors[name]}</div> : null;
}

function LogoPicker({
  label,
  value,
  onChange,
  access,
}: {
  label: string;
  value: string;
  onChange: (url: string) => void;
  access: Access;
}) {
  const [picking, setPicking] = useState(false);
  return (
    <div className="col-md-6 mb-3">
      <div className="form-label">{label}</div>
      <div className="d-flex align-items-center gap-2">
        {value ? (
          <div className="picker-thumb">
            {/* eslint-disable-next-line @next/next/no-img-element -- media library file */}
            <img src={value} alt="" style={{ width: 56, height: 56, objectFit: "contain" }} />
            <button
              type="button"
              className="picker-remove"
              aria-label={`Remove ${label}`}
              onClick={() => onChange("")}
            >
              &times;
            </button>
          </div>
        ) : null}
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => setPicking(true)}
        >
          <i className="bi bi-folder me-1" aria-hidden="true" /> {value ? "Change" : "Choose"}
        </button>
      </div>
      {picking ? (
        <FilePickerModal
          multiple={false}
          imagesOnly
          access={access}
          onClose={() => setPicking(false)}
          onPick={(files) => {
            setPicking(false);
            if (files[0]) onChange(files[0].url);
          }}
        />
      ) : null}
    </div>
  );
}

export function WebsiteSettingsForms({
  isStore,
  siteUrl,
  settings,
  searchConsole,
  countries,
  states,
  readOnly,
  fileAccess,
}: {
  isStore: boolean;
  siteUrl: string;
  settings: WebsiteSettings;
  searchConsole: string;
  countries: Array<{ id: string; name: string }>;
  states: Array<{ id: string; name: string; parent: string }>;
  readOnly: boolean;
  fileAccess: Access;
}) {
  const router = useRouter();
  const [flash, setFlash] = useState<{ kind: "success" | "danger"; text: string } | null>(null);
  const [errors, setErrors] = useState<Record<string, Errors>>({});
  const [type, setType] = useState(isStore ? "ecommerce" : "informative");
  const [ga, setGa] = useState(settings.google_analytics.view_id);
  const [console_, setConsole] = useState(searchConsole);
  const [pixel, setPixel] = useState(settings.facebook_pixel_id.pixel_id);
  const [refund, setRefund] = useState(settings.refund_policy.allow_days);
  const [orderEmails, setOrderEmails] = useState(settings.notifications.order_emails.join(", "));
  const [robots, setRobots] = useState(settings.robots_data.robotsdata);
  const [comments, setComments] = useState(settings.product_settings.allow_comments);
  const [donation, setDonation] = useState(settings.donations.allow_donation);
  const [whatsapp, setWhatsapp] = useState(settings.contact.whatsapp_number);
  const [prefix, setPrefix] = useState(settings.order_format.order_custom_prefix);
  const [format, setFormat] = useState(settings.order_format.order_no_format);
  const [taxes, setTaxes] = useState<TaxRule[]>(settings.tax_rules);
  const [method, setMethod] = useState<string>(settings.auth_preference.method);
  const [provider, setProvider] = useState(settings.auth_preference.provider);
  const [logos, setLogos] = useState<Partial<Record<LogoKey, string>>>(settings.store_logo);
  const [shippingType, setShippingType] = useState(settings.shipping.shipping_type);
  const [fixedPrice, setFixedPrice] = useState(settings.shipping.shipping_fixed_price);
  const [ranges, setRanges] = useState<ShippingRange[]>(settings.shipping.shipping_ranges);

  const save: Save = async (card, values) => {
    const result = await saveWebsiteCardAction(card, values).catch(() => ({
      ok: false,
      message: "The server could not be reached. Try again.",
      errors: undefined,
    }));
    setErrors((current) => ({ ...current, [card]: result.errors ?? {} }));
    setFlash({ kind: result.ok ? "success" : "danger", text: result.message });
    if (result.ok && (card === "store_logo" || card === "website_type")) router.refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
    return result.errors ?? {};
  };
  const e = (card: string) => errors[card] ?? {};
  const firstLogo = LOGO_FIELDS.map((field) => logos[field.key]).find(Boolean);

  return (
    <div>
      {flash ? (
        <div
          className={`alert alert-${flash.kind} alert-dismissible fade show`}
          role={flash.kind === "danger" ? "alert" : "status"}
        >
          {flash.text}
          <button
            type="button"
            className="btn-close"
            aria-label="Close"
            onClick={() => setFlash(null)}
          />
        </div>
      ) : null}
      <h3 className="card-title mb-4">Website Settings</h3>

      <div className="row g-4 pb-3">
        <Card
          title="Website Configuration"
          button="Save Settings"
          readOnly={readOnly}
          onSave={async () => {
            if (type === "ecommerce" && !isStore) {
              const answer = await Swal.fire({
                title: "Switch to E-commerce?",
                text: "Products, orders and payments are added to the admin panel. An e-commerce website cannot be changed back to Informative.",
                icon: "warning",
                showCancelButton: true,
                confirmButtonText: "Yes, switch",
                confirmButtonColor: "#1c4179",
              });
              if (!answer.isConfirmed) return;
            }
            await save("website_type", { website_type: type });
            if (type === "ecommerce" && !isStore) window.location.reload();
          }}
        >
          <label htmlFor="websiteType" className="form-label">
            Website Type
          </label>
          <select
            id="websiteType"
            className="form-select"
            value={type}
            disabled={isStore}
            onChange={(event) => setType(event.target.value)}
          >
            <option value="informative">Informative</option>
            <option value="ecommerce">E-commerce</option>
          </select>
          {isStore ? (
            <div className="form-text">
              E-commerce websites cannot be changed back to Informative.
            </div>
          ) : null}
        </Card>

        <Card
          title="Google Analytics"
          button="Save Analytics"
          readOnly={readOnly}
          onSave={async () => void (await save("google_analytics", { view_id: ga }))}
        >
          <label htmlFor="ga-view-id" className="form-label">
            Analytics View ID <span className="text-secondary small">(Ex. G-AB01CD34EF)</span>
          </label>
          <input
            id="ga-view-id"
            className={`form-control ${e("google_analytics").view_id ? "is-invalid" : ""}`}
            placeholder="e.g., G-AB01CD34EF"
            value={ga}
            onChange={(event) => setGa(event.target.value)}
          />
          <Note errors={e("google_analytics")} name="view_id" />
          <div className="form-text">Adds Google Analytics to every page of the website.</div>
        </Card>

        <Card
          title="Google Search Console"
          button="Save Search Console"
          readOnly={readOnly}
          onSave={async () => void (await save("search_console", { webmaster_view_id: console_ }))}
        >
          <label htmlFor="ga-webmaster-id" className="form-label">
            Search Console ID <span className="text-secondary small">(Ex. XYZ123)</span>
          </label>
          <input
            id="ga-webmaster-id"
            className={`form-control ${e("search_console").webmaster_view_id ? "is-invalid" : ""}`}
            placeholder="e.g., XYZ123"
            value={console_}
            onChange={(event) => setConsole(event.target.value)}
          />
          <Note errors={e("search_console")} name="webmaster_view_id" />
          <div className="form-text">
            The code from Google&apos;s HTML tag verification. Same as Settings → SEO.
          </div>
        </Card>

        <Card
          title="Facebook Pixel ID"
          button="Save Facebook Pixel"
          readOnly={readOnly}
          onSave={async () => void (await save("facebook_pixel_id", { pixel_id: pixel }))}
        >
          <label htmlFor="ga-fbpixel-id" className="form-label">
            Facebook Pixel ID <span className="text-secondary small">(Ex. 895346756255687)</span>
          </label>
          <input
            id="ga-fbpixel-id"
            className={`form-control ${e("facebook_pixel_id").pixel_id ? "is-invalid" : ""}`}
            placeholder="e.g., 895346756255687"
            value={pixel}
            onChange={(event) => setPixel(event.target.value)}
          />
          <Note errors={e("facebook_pixel_id")} name="pixel_id" />
        </Card>

        {isStore ? (
          <>
            <Card
              title="Refund Policy"
              button="Save Policy"
              readOnly={readOnly}
              onSave={async () => void (await save("refund_policy", { allow_days: refund }))}
            >
              <label htmlFor="refund-days" className="form-label">
                Refund Period (in days)
              </label>
              <input
                id="refund-days"
                type="number"
                min={0}
                className={`form-control ${e("refund_policy").allow_days ? "is-invalid" : ""}`}
                placeholder="e.g., 30"
                value={refund}
                onChange={(event) => setRefund(event.target.value)}
              />
              <Note errors={e("refund_policy")} name="allow_days" />
            </Card>
            <Card
              title="Order Email"
              button="Save Emails"
              readOnly={readOnly}
              onSave={async () => void (await save("notifications", { order_emails: orderEmails }))}
            >
              <label htmlFor="order-email" className="form-label">
                Add Emails (Comma Separated)
              </label>
              <input
                id="order-email"
                className={`form-control ${e("notifications").order_emails ? "is-invalid" : ""}`}
                placeholder="e.g., example1@gmail.com, example2@gmail.com"
                value={orderEmails}
                onChange={(event) => setOrderEmails(event.target.value)}
              />
              <Note errors={e("notifications")} name="order_emails" />
            </Card>
          </>
        ) : null}

        <Card
          title="Robot.txt Data"
          button="Save Robots Data"
          readOnly={readOnly}
          onSave={async () => void (await save("robots_data", { robotsdata: robots }))}
          footer={
            <a
              href={`${siteUrl}/robots.txt`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-secondary btn-sm me-2"
            >
              Check Your Robots.txt
            </a>
          }
        >
          <textarea
            id="robots-data"
            aria-label="Robots.txt data"
            className={`form-control font-monospace ${e("robots_data").robotsdata ? "is-invalid" : ""}`}
            rows={6}
            placeholder={"User-agent: *\nDisallow: /private"}
            value={robots}
            onChange={(event) => setRobots(event.target.value)}
          />
          <Note errors={e("robots_data")} name="robotsdata" />
          <div className="form-text">
            Leave empty for the standard file. The admin panel is always kept out, and the sitemap
            line is added for you.
          </div>
        </Card>

        {isStore ? (
          <>
            <Card
              title="Product Settings"
              button="Save Settings"
              readOnly={readOnly}
              onSave={async () =>
                void (await save("product_settings", { allow_comments: comments }))
              }
            >
              <div className="form-check form-switch fs-5">
                <input
                  id="allow-comments"
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  checked={comments}
                  onChange={(event) => setComments(event.target.checked)}
                />
                <label className="form-check-label fs-6" htmlFor="allow-comments">
                  Allow Comments on Products?
                </label>
              </div>
            </Card>
            <Card
              title="Donation"
              button="Save Donation"
              readOnly={readOnly}
              onSave={async () => void (await save("donations", { allow_donation: donation }))}
            >
              <div className="form-check form-switch fs-5">
                <input
                  id="allow-donation"
                  className="form-check-input"
                  type="checkbox"
                  role="switch"
                  checked={donation}
                  onChange={(event) => setDonation(event.target.checked)}
                />
                <label className="form-check-label fs-6" htmlFor="allow-donation">
                  Allow Donation
                </label>
              </div>
            </Card>
          </>
        ) : null}

        <Card
          title="Whatsapp Number"
          help="This number is shown on your website for customers to contact you via WhatsApp."
          button="Save Contact"
          readOnly={readOnly}
          onSave={async () => void (await save("contact", { whatsapp_number: whatsapp }))}
        >
          <label htmlFor="whatsapp-number" className="form-label">
            Whatsapp Number
          </label>
          <input
            id="whatsapp-number"
            className={`form-control ${e("contact").whatsapp_number ? "is-invalid" : ""}`}
            placeholder="Enter a whatsapp number"
            value={whatsapp}
            onChange={(event) => setWhatsapp(event.target.value)}
          />
          <Note errors={e("contact")} name="whatsapp_number" />
          <div className="form-text">
            With the country code, e.g. +919876543210. A WhatsApp button appears on the website.
          </div>
        </Card>

        {isStore ? (
          <Card
            title="Order_No Format"
            button="Save Format"
            readOnly={readOnly}
            onSave={async () =>
              void (await save("order_format", {
                order_custom_prefix: prefix,
                order_no_format: format,
              }))
            }
          >
            <div className="mb-3">
              <label htmlFor="orderCustomPrefix" className="form-label small">
                Custom Prefix Name
              </label>
              <input
                id="orderCustomPrefix"
                className={`form-control form-control-sm ${e("order_format").order_custom_prefix ? "is-invalid" : ""}`}
                placeholder="e.g. ORD"
                value={prefix}
                onChange={(event) => setPrefix(event.target.value)}
              />
              <Note errors={e("order_format")} name="order_custom_prefix" />
            </div>
            <label htmlFor="orderNoFormat" className="form-label small">
              Order Number Format
            </label>
            <select
              id="orderNoFormat"
              className="form-select form-select-sm"
              value={format}
              onChange={(event) => setFormat(event.target.value)}
            >
              {ORDER_NO_FORMATS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Card>
        ) : null}

        {isStore ? (
          <Card
            title="Tax Rules"
            width="col-md-12"
            button="Save Taxes"
            readOnly={readOnly}
            onSave={async () => void (await save("tax_rules", { rules: taxes }))}
            footer={
              <button
                type="button"
                className="btn btn-warning btn-sm me-2"
                onClick={() =>
                  setTaxes((current) => [
                    ...current,
                    { region: "", states: [], percent: "", name: "" },
                  ])
                }
              >
                <i className="bi bi-plus-lg me-1" aria-hidden="true" />
                Add Rule
              </button>
            }
          >
            {taxes.length === 0 ? (
              <p className="text-body-secondary mb-0">
                No tax rules yet. Click &quot;Add Rule&quot;.
              </p>
            ) : null}
            {taxes.map((rule, index) => {
              const set = (change: Partial<TaxRule>) =>
                setTaxes((current) =>
                  current.map((item, position) =>
                    position === index ? { ...item, ...change } : item,
                  ),
                );
              const regionStates = states.filter((state) => state.parent === rule.region);
              return (
                <div key={index} className="row g-3 align-items-start mb-3">
                  <div className="col-md-2">
                    <label className="form-label small" htmlFor={`tax-region-${index}`}>
                      Region
                    </label>
                    <select
                      id={`tax-region-${index}`}
                      className={`form-select ${e("tax_rules")[`${index}.region`] ? "is-invalid" : ""}`}
                      value={rule.region}
                      onChange={(event) => set({ region: event.target.value, states: [] })}
                    >
                      <option value="">Select Region</option>
                      {countries.map((country) => (
                        <option key={country.id} value={country.id}>
                          {country.name}
                        </option>
                      ))}
                    </select>
                    <Note errors={e("tax_rules")} name={`${index}.region`} />
                  </div>
                  <div className="col-md-5">
                    <label className="form-label small" htmlFor={`tax-states-${index}`}>
                      State{" "}
                      <span className="text-body-secondary">(none chosen: the whole region)</span>
                    </label>
                    <select
                      id={`tax-states-${index}`}
                      multiple
                      className="form-select"
                      size={Math.min(4, Math.max(2, regionStates.length))}
                      value={rule.states}
                      onChange={(event) =>
                        set({
                          states: Array.from(event.target.selectedOptions).map(
                            (option) => option.value,
                          ),
                        })
                      }
                    >
                      {regionStates.map((state) => (
                        <option key={state.id} value={state.id}>
                          {state.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small" htmlFor={`tax-percent-${index}`}>
                      Tax %
                    </label>
                    <input
                      id={`tax-percent-${index}`}
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      className={`form-control ${e("tax_rules")[`${index}.percent`] ? "is-invalid" : ""}`}
                      placeholder="e.g., 18"
                      value={rule.percent}
                      onChange={(event) => set({ percent: event.target.value })}
                    />
                    <Note errors={e("tax_rules")} name={`${index}.percent`} />
                  </div>
                  <div className="col-md-2">
                    <label className="form-label small" htmlFor={`tax-name-${index}`}>
                      Tax Name
                    </label>
                    <input
                      id={`tax-name-${index}`}
                      className={`form-control ${e("tax_rules")[`${index}.name`] ? "is-invalid" : ""}`}
                      placeholder="e.g., GST"
                      value={rule.name}
                      onChange={(event) => set({ name: event.target.value })}
                    />
                    <Note errors={e("tax_rules")} name={`${index}.name`} />
                  </div>
                  <div className="col-md-1 d-flex align-items-end pt-4">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      title="Remove row"
                      aria-label="Remove row"
                      onClick={() =>
                        setTaxes((current) => current.filter((_, position) => position !== index))
                      }
                    >
                      <i className="bi bi-trash" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </Card>
        ) : null}

        {isStore ? (
          <Card
            title="Customer Authentication Method"
            width="col-md-6"
            button="Save Authentication Method"
            readOnly={readOnly}
            onSave={async () => void (await save("auth_preference", { method, provider }))}
          >
            <p className="text-secondary small mb-3">
              Select how customers will authenticate when logging in to your website:
            </p>
            {[
              {
                value: "mobile_otp",
                title: "Phone + OTP",
                text: "Customers receive a one-time password via SMS or WhatsApp on their phone number",
              },
              {
                value: "email_otp",
                title: "Email + OTP",
                text: "Customers receive a one-time password via email (no password required)",
              },
              {
                value: "email_password",
                title: "Email + Password",
                text: "Traditional login with email and password",
              },
            ].map((option) => (
              <div key={option.value} className="mb-3">
                <div className="form-check">
                  <input
                    id={`auth-${option.value}`}
                    className="form-check-input"
                    type="radio"
                    name="auth_method"
                    checked={method === option.value}
                    onChange={() => {
                      setMethod(option.value);
                      setProvider(AUTH_PROVIDERS[option.value][0].value);
                    }}
                  />
                  <label className="form-check-label" htmlFor={`auth-${option.value}`}>
                    <strong>{option.title}</strong>
                    <br />
                    <small className="text-body-secondary">{option.text}</small>
                  </label>
                </div>
                {method === option.value ? (
                  <div className="mt-2 ms-4">
                    <label className="form-label small" htmlFor={`provider-${option.value}`}>
                      Select Provider
                    </label>
                    <select
                      id={`provider-${option.value}`}
                      className="form-select form-select-sm"
                      style={{ maxWidth: 200 }}
                      value={provider}
                      onChange={(event) => setProvider(event.target.value)}
                    >
                      {AUTH_PROVIDERS[option.value].map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
              </div>
            ))}
            <Note errors={e("auth_preference")} name="method" />
          </Card>
        ) : null}

        <Card
          title={isStore ? "Store Logo" : "Website Logo"}
          width="col-md-6"
          button="Save Logo"
          readOnly={readOnly}
          onSave={async () => void (await save("store_logo", logos))}
          headerExtra={
            firstLogo && !readOnly ? (
              <button
                type="button"
                className="btn btn-sm btn-outline-warning"
                title="Apply the first selected logo to all fields"
                onClick={() =>
                  setLogos(Object.fromEntries(LOGO_FIELDS.map((field) => [field.key, firstLogo])))
                }
              >
                <i className="bi bi-files me-1" aria-hidden="true" />
                Apply to All
              </button>
            ) : null
          }
        >
          <div className="row">
            {LOGO_FIELDS.map((field) => (
              <LogoPicker
                key={field.key}
                label={field.label}
                value={logos[field.key] ?? ""}
                access={fileAccess}
                onChange={(url) => setLogos((current) => ({ ...current, [field.key]: url }))}
              />
            ))}
          </div>
          <div className="form-text">
            Favicon shows in the browser tab (falling back to Primary, Header, or active theme logo
            if unset). Header Logo (Light) shows in the website header, and Admin Panel Logo shows
            in the admin sidebar header.
          </div>
        </Card>

        {isStore ? (
          <Card
            title="Standard Shipping"
            width="col-md-6"
            button="Save Shipping"
            readOnly={readOnly}
            onSave={async () =>
              void (await save("shipping", {
                shipping_type: shippingType,
                shipping_fixed_price: fixedPrice,
                shipping_ranges: ranges,
              }))
            }
          >
            <div className="mb-3 d-flex">
              {(["fixed", "range"] as const).map((option) => (
                <div key={option} className={`form-check ${option === "range" ? "ms-4" : ""}`}>
                  <input
                    id={`shipping-${option}`}
                    className="form-check-input"
                    type="radio"
                    name="shipping_type"
                    checked={shippingType === option}
                    onChange={() => setShippingType(option)}
                  />
                  <label
                    className="form-check-label text-capitalize"
                    htmlFor={`shipping-${option}`}
                  >
                    {option}
                  </label>
                </div>
              ))}
            </div>
            {shippingType === "fixed" ? (
              <div className="mb-3">
                <label htmlFor="shipping-cost-fixed" className="form-label">
                  Fixed Shipping Price
                </label>
                <input
                  id="shipping-cost-fixed"
                  type="number"
                  min={0}
                  className={`form-control ${e("shipping").shipping_fixed_price ? "is-invalid" : ""}`}
                  placeholder="e.g., 500"
                  value={fixedPrice}
                  onChange={(event) => setFixedPrice(event.target.value)}
                />
                <Note errors={e("shipping")} name="shipping_fixed_price" />
              </div>
            ) : (
              <div className="mb-3">
                <div className="d-flex justify-content-end">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary"
                    onClick={() =>
                      setRanges((current) => [
                        ...current,
                        { min_price: "", max_price: "", price: "" },
                      ])
                    }
                  >
                    Add Range
                  </button>
                </div>
                {ranges.length === 0 ? (
                  <div
                    className="d-flex justify-content-center align-items-center text-body-secondary"
                    style={{ minHeight: 100 }}
                  >
                    <span>
                      No ranges added yet. Click the <strong>&quot;Add Range&quot;</strong> button
                      above to create one.
                    </span>
                  </div>
                ) : null}
                {ranges.map((range, index) => {
                  const set = (change: Partial<ShippingRange>) =>
                    setRanges((current) =>
                      current.map((item, position) =>
                        position === index ? { ...item, ...change } : item,
                      ),
                    );
                  return (
                    <div key={index} className="row g-3 align-items-end mb-2">
                      {(["min_price", "max_price", "price"] as const).map((key) => (
                        <div key={key} className={key === "price" ? "col-4" : "col-3"}>
                          <label className="form-label small" htmlFor={`range-${index}-${key}`}>
                            {key === "min_price" ? "Min" : key === "max_price" ? "Max" : "Price"}
                          </label>
                          <input
                            id={`range-${index}-${key}`}
                            type="number"
                            min={0}
                            className="form-control"
                            value={range[key]}
                            onChange={(event) => set({ [key]: event.target.value })}
                          />
                        </div>
                      ))}
                      <div className="col-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          aria-label="Remove range"
                          onClick={() =>
                            setRanges((current) =>
                              current.filter((_, position) => position !== index),
                            )
                          }
                        >
                          X
                        </button>
                      </div>
                      <div className="col-12 mt-0">
                        <Note errors={e("shipping")} name={`range.${index}`} />
                      </div>
                    </div>
                  );
                })}
                <Note errors={e("shipping")} name="shipping_ranges" />
              </div>
            )}
          </Card>
        ) : null}
      </div>
    </div>
  );
}
