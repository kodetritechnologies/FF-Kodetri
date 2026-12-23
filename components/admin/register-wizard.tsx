"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { checkWebsiteSlugAction, registerWebsiteAction } from "@/app/admin/register/actions";
import {
  ThemePreviewPanel,
  type ThemeCategoryFilterOption,
  type ThemePreviewOption,
} from "@/components/admin/theme-preview-panel";
import { Field, SelectField, TextField, ToggleRow } from "@/components/install/fields";
import { PAYMENT_GATEWAYS, type GatewayId } from "@/lib/install/data";
import {
  registerAdminStepSchema,
  registerDesignStepSchema,
  registerStoreStepSchema,
  registerWebsiteStepSchema,
  slugifyWebsiteName,
  zodToFlatErrors,
  type RegisterCompleteInput,
  type RegisterFieldErrors,
} from "@/lib/platform/register-schema";

export type ThemeChoice = ThemePreviewOption;

type GatewayForm = { enabled: boolean; publicKey: string; secret: string };

const emptyGateway = (): GatewayForm => ({ enabled: false, publicKey: "", secret: "" });

const ALL_STEPS = [
  { id: "website", title: "Website" },
  { id: "design", title: "Design & Locale" },
  { id: "store", title: "Payments" },
  { id: "admin", title: "Admin Account" },
  { id: "theme", title: "Select Theme" },
  { id: "review", title: "Review & Launch" },
] as const;

type StepId = (typeof ALL_STEPS)[number]["id"];

function StepHead({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-1">
      <h2 className="h4 mb-1">{title}</h2>
      <p className="text-body-secondary mb-0">{description}</p>
    </div>
  );
}

function ReviewBlock({ title, rows }: { title: string; rows: Array<[string, string]> }) {
  return (
    <div className="card">
      <div className="card-header fw-semibold">{title}</div>
      <ul className="list-group list-group-flush">
        {rows.map(([label, value]) => (
          <li key={label} className="list-group-item d-flex justify-content-between gap-3">
            <span className="text-body-secondary">{label}</span>
            <span className="fw-medium text-end text-break">{value || "—"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface RegisterTimezoneOption {
  name: string;
  label: string;
  isDefault: boolean;
}

export interface RegisterCurrencyOption {
  code: string;
  name: string;
  symbol: string;
  isDefault: boolean;
}

export interface RegisterLanguageOption {
  code: string;
  name: string;
  direction: "ltr" | "rtl";
  isDefault: boolean;
}

export interface RegisterRegionOption {
  id: string;
  name: string;
  type: string;
  parent: string | null;
  isFeatured?: boolean;
}

export function RegisterWebsiteWizard({
  themes,
  themeCategories = [],
  timezones,
  currencies,
  languages,
  regions = [],
  rootDomain,
  port,
  scheme,
}: {
  themes: ThemeChoice[];
  themeCategories?: ThemeCategoryFilterOption[];
  timezones: RegisterTimezoneOption[];
  currencies: RegisterCurrencyOption[];
  languages: RegisterLanguageOption[];
  regions?: RegisterRegionOption[];
  rootDomain: string;
  port: string;
  scheme: string;
}) {
  const defaultTimezone = timezones.find((t) => t.isDefault)?.name ?? timezones[0]?.name ?? "UTC";
  const defaultLanguage = languages.find((l) => l.isDefault)?.code ?? languages[0]?.code ?? "en";
  const defaultCurrency = currencies.find((c) => c.isDefault)?.code ?? currencies[0]?.code ?? "USD";

  const [form, setForm] = useState<RegisterCompleteInput>({
    website: {
      siteName: "",
      slug: "",
      timezone: defaultTimezone,
      regionId: "",
      countryId: "",
      stateId: "",
      cityId: "",
      postalCode: "",
      landmark: "",
      street: "",
    },
    design: {
      categoryId: "",
      type: "informative",
      theme: themeCategories.length > 0 ? "" : (themes[0]?.id ?? ""),
      importSample: false,
      languages: [defaultLanguage],
      defaultLanguage,
      currency: defaultCurrency,
    },
    store: {
      gateways: {
        stripe: emptyGateway(),
        razorpay: emptyGateway(),
        paypal: emptyGateway(),
        phonepe: emptyGateway(),
      },
    },
    admin: { firstName: "", lastName: "", email: "", phone: "", password: "", confirmPassword: "" },
  });

  const [slugTouched, setSlugTouched] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState<RegisterFieldErrors>({});
  const [submitError, setSubmitError] = useState("");
  const [isCheckingSlug, startChecking] = useTransition();
  const [isSubmitting, startSubmitting] = useTransition();

  const isStore = form.design.type === "ecommerce";
  const steps = useMemo(
    () => (isStore ? [...ALL_STEPS] : ALL_STEPS.filter((s) => s.id !== "store")),
    [isStore],
  );
  const step = steps[stepIndex] ?? steps[0];

  const previewHost = `${form.website.slug || "your-site"}.${rootDomain}${port}`;
  const previewUrl = `${scheme}//${previewHost}`;

  function updateSection<K extends keyof RegisterCompleteInput>(
    section: K,
    patch: Partial<RegisterCompleteInput[K]>,
  ) {
    setForm((prev) => ({ ...prev, [section]: { ...prev[section], ...patch } }));
    setErrors({});
    setSubmitError("");
  }

  function updateGateway(id: GatewayId, patch: Partial<GatewayForm>) {
    setForm((prev) => ({
      ...prev,
      store: {
        ...prev.store,
        gateways: {
          ...prev.store.gateways,
          [id]: { ...prev.store.gateways[id], ...patch },
        },
      },
    }));
    setErrors({});
  }

  function handleSiteNameChange(value: string) {
    setForm((prev) => ({
      ...prev,
      website: {
        ...prev.website,
        siteName: value,
        slug: slugTouched ? prev.website.slug : slugifyWebsiteName(value),
      },
    }));
    setErrors({});
    setSubmitError("");
  }

  function handleSlugChange(value: string) {
    setSlugTouched(true);
    updateSection("website", { slug: value.toLowerCase().replace(/[^a-z0-9-]/g, "") });
  }

  function handleCategoryChange(categoryId: string) {
    if (!categoryId) {
      updateSection("design", {
        categoryId: "",
        theme: themeCategories.length > 0 ? "" : (themes[0]?.id ?? ""),
        importSample: false,
      });
      return;
    }
    const matching = themes.filter((t) =>
      (t.categories ?? []).some((c) => c.id === categoryId),
    );
    updateSection("design", {
      categoryId,
      theme: matching[0]?.id ?? "",
      importSample: false,
    });
  }

  function validateLocalStep(id: StepId): RegisterFieldErrors {
    if (id === "website") {
      const r = registerWebsiteStepSchema.safeParse(form.website);
      return r.success ? {} : zodToFlatErrors(r.error, "website");
    }
    if (id === "design") {
      const r = registerDesignStepSchema.safeParse(form.design);
      const out = r.success ? {} : zodToFlatErrors(r.error, "design");
      if (themeCategories.length > 0 && !form.design.categoryId) {
        out["design.categoryId"] = "Please select a website category";
      }
      return out;
    }
    if (id === "store") {
      const r = registerStoreStepSchema.safeParse(form.store);
      return r.success ? {} : zodToFlatErrors(r.error, "store");
    }
    if (id === "admin") {
      const r = registerAdminStepSchema.safeParse(form.admin);
      return r.success ? {} : zodToFlatErrors(r.error, "admin");
    }
    if (id === "theme") {
      const r = registerDesignStepSchema.shape.theme.safeParse(form.design.theme);
      return r.success ? {} : { "design.theme": r.error.issues[0]?.message ?? "Invalid theme" };
    }
    return {};
  }

  function goNext() {
    const localErrors = validateLocalStep(step.id);
    if (Object.keys(localErrors).length > 0) {
      setErrors(localErrors);
      return;
    }

    if (step.id === "website") {
      startChecking(async () => {
        const res = await checkWebsiteSlugAction(form.website.slug);
        if (!res.ok) {
          setErrors({ "website.slug": res.error ?? "Subdomain unavailable" });
          return;
        }
        updateSection("website", { slug: res.slug });
        setStepIndex((i) => Math.min(steps.length - 1, i + 1));
      });
      return;
    }

    setErrors({});
    setStepIndex((i) => Math.min(steps.length - 1, i + 1));
  }

  function goBack() {
    setErrors({});
    setSubmitError("");
    setStepIndex((i) => Math.max(0, i - 1));
  }

  function submit() {
    setSubmitError("");
    startSubmitting(async () => {
      const res = await registerWebsiteAction(form);
      if (res.ok) {
        window.location.assign(res.redirectUrl);
        return;
      }
      if (res.fieldErrors) {
        setErrors(res.fieldErrors);
        const firstKey = Object.keys(res.fieldErrors)[0] ?? "";
        if (firstKey === "design.theme") {
          const idx = steps.findIndex((s) => s.id === "theme");
          if (idx >= 0) setStepIndex(idx);
        } else {
          const section = firstKey.split(".")[0] as StepId;
          const idx = steps.findIndex((s) => s.id === section);
          if (idx >= 0) setStepIndex(idx);
        }
      }
      if (res.error) setSubmitError(res.error);
    });
  }

  const countryOptions = useMemo(
    () =>
      regions
        .filter((r) => r.type === "country")
        .sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)) || a.name.localeCompare(b.name)),
    [regions],
  );
  const stateOptions = useMemo(
    () =>
      form.website.countryId
        ? regions
            .filter((r) => r.parent === form.website.countryId)
            .sort((a, b) => a.name.localeCompare(b.name))
        : [],
    [regions, form.website.countryId],
  );
  const cityOptions = useMemo(
    () =>
      form.website.stateId
        ? regions
            .filter((r) => r.parent === form.website.stateId)
            .sort((a, b) => a.name.localeCompare(b.name))
        : [],
    [regions, form.website.stateId],
  );

  const busy = isCheckingSlug || isSubmitting;

  return (
    <div style={{ maxWidth: step.id === "theme" ? 1040 : 780, transition: "max-width 0.2s ease" }} className="mx-auto">
      <ol className="setup-steps" aria-label="Registration steps">
        {steps.map((item, idx) => (
          <li
            key={item.id}
            className={idx === stepIndex ? "is-current" : idx < stepIndex ? "is-done" : ""}
          >
            <span>{idx < stepIndex ? "✓" : idx + 1}</span>
            <span>{item.title}</span>
          </li>
        ))}
      </ol>

      <div className="card shadow">
        <div className="card-body p-4">
          {step.id === "website" && (
            <div className="u-stack">
              <StepHead
                title="Create your website"
                description="Choose a name and subdomain address for your website and admin panel."
              />

              <TextField
                id="reg-site-name"
                label="Website name"
                required
                placeholder="Test"
                value={form.website.siteName}
                error={errors["website.siteName"]}
                onChange={handleSiteNameChange}
              />

              <Field
                id="reg-slug"
                label="Website subdomain"
                required
                error={errors["website.slug"]}
                hint="Lowercase letters, numbers, and hyphens only."
              >
                <div className="input-group">
                  <span className="input-group-text">{`${scheme}//`}</span>
                  <input
                    id="reg-slug"
                    type="text"
                    className={`form-control ${errors["website.slug"] ? "is-invalid" : ""}`}
                    placeholder="test"
                    value={form.website.slug}
                    onChange={(e) => handleSlugChange(e.target.value)}
                  />
                  <span className="input-group-text">.{rootDomain}{port}</span>
                </div>
              </Field>

              <div className="alert alert-light border small mb-0">
                <div>
                  <strong>Website URL:</strong> <code>{previewUrl}</code>
                </div>
                <div>
                  <strong>Admin panel URL:</strong> <code>{previewUrl}/admin/login</code>
                </div>
              </div>

              <div className="row g-3">
                <div className="col-md-4">
                  <SelectField
                    id="reg-country"
                    label="Country"
                    value={form.website.countryId ?? ""}
                    error={errors["website.countryId"]}
                    options={[
                      { value: "", label: "-- Select Country --" },
                      ...countryOptions.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                    onChange={(v) =>
                      updateSection("website", {
                        countryId: v,
                        stateId: "",
                        cityId: "",
                        regionId: v,
                      })
                    }
                  />
                </div>
                <div className="col-md-4">
                  <SelectField
                    id="reg-state"
                    label="State"
                    value={form.website.stateId ?? ""}
                    error={errors["website.stateId"]}
                    options={[
                      {
                        value: "",
                        label: form.website.countryId
                          ? stateOptions.length > 0
                            ? "-- Select State --"
                            : "No states listed"
                          : "Select Country first",
                      },
                      ...stateOptions.map((s) => ({ value: s.id, label: s.name })),
                    ]}
                    onChange={(v) =>
                      updateSection("website", {
                        stateId: v,
                        cityId: "",
                        regionId: v || form.website.countryId || "",
                      })
                    }
                  />
                </div>
                <div className="col-md-4">
                  <SelectField
                    id="reg-city"
                    label="City"
                    value={form.website.cityId ?? ""}
                    error={errors["website.cityId"]}
                    options={[
                      {
                        value: "",
                        label: form.website.stateId
                          ? cityOptions.length > 0
                            ? "-- Select City --"
                            : "No cities listed"
                          : "Select State first",
                      },
                      ...cityOptions.map((c) => ({ value: c.id, label: c.name })),
                    ]}
                    onChange={(v) =>
                      updateSection("website", {
                        cityId: v,
                        regionId: v || form.website.stateId || form.website.countryId || "",
                      })
                    }
                  />
                </div>
              </div>

              <div className="row g-3">
                <div className="col-md-4">
                  <TextField
                    id="reg-postal-code"
                    label="Postal code"
                    placeholder="452001"
                    value={form.website.postalCode ?? ""}
                    error={errors["website.postalCode"]}
                    onChange={(v) => updateSection("website", { postalCode: v })}
                  />
                </div>
                <div className="col-md-4">
                  <TextField
                    id="reg-landmark"
                    label="Landmark"
                    placeholder="Near Main Square"
                    value={form.website.landmark ?? ""}
                    error={errors["website.landmark"]}
                    onChange={(v) => updateSection("website", { landmark: v })}
                  />
                </div>
                <div className="col-md-4">
                  <TextField
                    id="reg-street"
                    label="Street"
                    placeholder="12 MG Road"
                    value={form.website.street ?? ""}
                    error={errors["website.street"]}
                    onChange={(v) => updateSection("website", { street: v })}
                  />
                </div>
              </div>

              <SelectField
                id="reg-timezone"
                label="Timezone"
                required
                value={form.website.timezone}
                error={errors["website.timezone"]}
                options={timezones.map((z) => ({ value: z.name, label: z.label || z.name }))}
                onChange={(v) => updateSection("website", { timezone: v })}
              />
            </div>
          )}

          {step.id === "design" && (
            <div className="u-stack">
              <StepHead
                title="Design & locale"
                description="Choose your website category, type, language, and default currency."
              />

              {themeCategories.length > 0 ? (
                <SelectField
                  id="reg-website-category"
                  label="Website category"
                  required
                  value={form.design.categoryId ?? ""}
                  error={errors["design.categoryId"]}
                  options={[
                    { value: "", label: "-- Select Website Category --" },
                    ...themeCategories.map((cat) => ({
                      value: cat.id,
                      label: cat.name,
                    })),
                  ]}
                  onChange={handleCategoryChange}
                />
              ) : null}

              <fieldset>
                <legend className="form-label fs-6">Website type</legend>
                <div className="u-grid-2">
                  {(
                    [
                      ["informative", "Informative", "Pages, blog, forms, tours and custom content."],
                      ["ecommerce", "E-commerce", "Everything in Informative, plus products, orders and payments."],
                    ] as const
                  ).map(([value, title, description]) => (
                    <label
                      key={value}
                      className={`choice-card ${form.design.type === value ? "is-selected" : ""}`}
                    >
                      <input
                        type="radio"
                        name="reg-site-type"
                        className="visually-hidden"
                        checked={form.design.type === value}
                        onChange={() => updateSection("design", { type: value })}
                      />
                      <span className="d-block fw-semibold">{title}</span>
                      <span className="d-block text-body-secondary small">{description}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="u-grid-2">
                <SelectField
                  id="reg-default-lang"
                  label="Language"
                  required
                  value={form.design.defaultLanguage}
                  error={errors["design.defaultLanguage"] || errors["design.languages"]}
                  options={languages.map((l) => ({
                    value: l.code,
                    label: `${l.name} (${l.code})`,
                  }))}
                  onChange={(v) =>
                    updateSection("design", {
                      languages: v ? [v] : [],
                      defaultLanguage: v,
                    })
                  }
                />
                <SelectField
                  id="reg-currency"
                  label="Default currency"
                  required
                  value={form.design.currency}
                  error={errors["design.currency"]}
                  options={currencies.map((c) => ({
                    value: c.code,
                    label: `${c.name} (${c.code} ${c.symbol})`,
                  }))}
                  onChange={(v) => updateSection("design", { currency: v })}
                />
              </div>
            </div>
          )}

          {step.id === "store" && (
            <div className="u-stack">
              <StepHead
                title="Payment gateways"
                description="Optionally connect payment providers for your store now, or leave them off and configure later."
              />
              {PAYMENT_GATEWAYS.map((gw) => {
                const value = form.store.gateways[gw.id];
                return (
                  <div key={gw.id} className="u-stack">
                    <ToggleRow
                      id={`reg-gw-${gw.id}`}
                      label={gw.name}
                      checked={value.enabled}
                      onChange={(v) => updateGateway(gw.id, { enabled: v })}
                    />
                    {value.enabled ? (
                      <div className="u-grid-2">
                        <TextField
                          id={`reg-gw-${gw.id}-public`}
                          label={gw.publicLabel}
                          required
                          value={value.publicKey}
                          error={errors[`store.gateways.${gw.id}.publicKey`]}
                          onChange={(v) => updateGateway(gw.id, { publicKey: v })}
                        />
                        <TextField
                          id={`reg-gw-${gw.id}-secret`}
                          label={gw.secretLabel}
                          required
                          type="password"
                          autoComplete="new-password"
                          value={value.secret}
                          hint="Stored encrypted."
                          onChange={(v) => updateGateway(gw.id, { secret: v })}
                        />
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}

          {step.id === "admin" && (
            <div className="u-stack">
              <StepHead
                title="Admin account"
                description="Your credentials to manage your new website's CoreUI admin panel."
              />
              <div className="u-grid-2">
                <TextField
                  id="reg-first"
                  label="First name"
                  required
                  autoComplete="given-name"
                  value={form.admin.firstName}
                  error={errors["admin.firstName"]}
                  onChange={(v) => updateSection("admin", { firstName: v })}
                />
                <TextField
                  id="reg-last"
                  label="Last name"
                  autoComplete="family-name"
                  value={form.admin.lastName}
                  error={errors["admin.lastName"]}
                  onChange={(v) => updateSection("admin", { lastName: v })}
                />
              </div>
              <div className="u-grid-2">
                <TextField
                  id="reg-email"
                  label="Email"
                  required
                  type="email"
                  autoComplete="email"
                  value={form.admin.email}
                  error={errors["admin.email"]}
                  onChange={(v) => updateSection("admin", { email: v })}
                />
                <TextField
                  id="reg-phone"
                  label="Phone"
                  type="tel"
                  autoComplete="tel"
                  value={form.admin.phone}
                  error={errors["admin.phone"]}
                  onChange={(v) => updateSection("admin", { phone: v })}
                />
              </div>
              <div className="u-grid-2">
                <TextField
                  id="reg-password"
                  label="Password"
                  required
                  type="password"
                  autoComplete="new-password"
                  value={form.admin.password}
                  error={errors["admin.password"]}
                  hint="At least 8 characters, with a letter and a number."
                  onChange={(v) => updateSection("admin", { password: v })}
                />
                <TextField
                  id="reg-confirm"
                  label="Confirm password"
                  required
                  type="password"
                  autoComplete="new-password"
                  value={form.admin.confirmPassword}
                  error={errors["admin.confirmPassword"]}
                  onChange={(v) => updateSection("admin", { confirmPassword: v })}
                />
              </div>
            </div>
          )}

          {step.id === "theme" && (
            <div className="u-stack">
              <StepHead
                title="Select theme & preview"
                description="Pick a storefront theme and inspect the live preview before launching."
              />
              <ThemePreviewPanel
                themes={themes}
                selectedCategory={
                  themeCategories.find((c) => c.id === form.design.categoryId) ?? null
                }
                selectedThemeId={form.design.theme}
                onSelectTheme={(id) =>
                  updateSection("design", id ? { theme: id } : { theme: "", importSample: false })
                }
                previewUrl={previewUrl}
                siteName={form.website.siteName}
                siteType={form.design.type}
                themeError={errors["design.theme"]}
              />
            </div>
          )}

          {step.id === "review" && (
            <div className="u-stack">
              <StepHead
                title="Review & launch"
                description="Verify your choices below. Submitting creates your website and signs you straight into its admin panel."
              />
              <ReviewBlock
                title="Website & Address"
                rows={[
                  ["Website name", form.website.siteName],
                  ["Website URL", previewUrl],
                  ["Admin panel URL", `${previewUrl}/admin/login`],
                  [
                    "Location",
                    [
                      regions.find((r) => r.id === form.website.cityId)?.name,
                      regions.find((r) => r.id === form.website.stateId)?.name,
                      regions.find((r) => r.id === form.website.countryId)?.name,
                    ]
                      .filter(Boolean)
                      .join(", ") || "—",
                  ],
                  ["Postal code", form.website.postalCode || "—"],
                  ["Landmark", form.website.landmark || "—"],
                  ["Street", form.website.street || "—"],
                  ["Timezone", form.website.timezone],
                ]}
              />
              <ReviewBlock
                title="Design & Locale"
                rows={[
                  ...(form.design.categoryId
                    ? [
                        [
                          "Website category",
                          themeCategories.find((c) => c.id === form.design.categoryId)?.name ?? "—",
                        ] as [string, string],
                      ]
                    : []),
                  ["Type", isStore ? "E-commerce" : "Informative"],
                  [
                    "Theme",
                    form.design.theme
                      ? `${themes.find((t) => t.id === form.design.theme)?.name ?? form.design.theme}${form.design.importSample ? " (with dummy data)" : " (theme only)"}`
                      : "Built-in design",
                  ],
                  [
                    "Language",
                    languages.find((l) => l.code === form.design.defaultLanguage)?.name ??
                      form.design.defaultLanguage,
                  ],
                  ["Currency", form.design.currency],
                ]}
              />
              {isStore ? (
                <ReviewBlock
                  title="Payments"
                  rows={[
                    [
                      "Gateways enabled",
                      PAYMENT_GATEWAYS.filter((g) => form.store.gateways[g.id].enabled)
                        .map((g) => g.name)
                        .join(", ") || "None yet",
                    ],
                  ]}
                />
              ) : null}
              <ReviewBlock
                title="Admin Account"
                rows={[
                  ["Name", `${form.admin.firstName} ${form.admin.lastName}`.trim()],
                  ["Email", form.admin.email],
                  ["Phone", form.admin.phone || "—"],
                ]}
              />
              {form.design.theme ? (
                <label
                  htmlFor="reg-import-sample"
                  className="card border-primary-subtle bg-light-subtle p-3 d-flex flex-row align-items-start gap-3 mb-0"
                  style={{ cursor: "pointer" }}
                >
                  <input
                    type="checkbox"
                    id="reg-import-sample"
                    className="form-check-input mt-1 flex-shrink-0"
                    checked={form.design.importSample}
                    onChange={(e) => updateSection("design", { importSample: e.target.checked })}
                  />
                  <div>
                    <div className="fw-semibold d-flex align-items-center gap-2">
                      <span>Select with dummy data</span>
                      <span
                        className={`badge ${form.design.importSample ? "bg-primary" : "bg-secondary-subtle text-body-secondary"}`}
                      >
                        {form.design.importSample ? "Full demo website" : "Theme design only"}
                      </span>
                    </div>
                    <div className="small text-body-secondary mt-1">
                      {(() => {
                        const selected = themes.find((t) => t.id === form.design.theme);
                        const summary = selected?.sampleSummary;
                        if (summary) {
                          return `Check to pre-populate the entire website with demo content (${summary}). Leave unchecked to apply only the theme layout without dummy pages or records.`;
                        }
                        return `Check to populate starter demo content for "${selected?.name ?? form.design.theme}". Leave unchecked to apply only the theme layout.`;
                      })()}
                    </div>
                  </div>
                </label>
              ) : null}
              {submitError ? (
                <div className="alert alert-danger mb-0" role="alert">
                  {submitError}
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="card-footer bg-white d-flex justify-content-between align-items-center gap-3 py-3">
          <div className="d-flex align-items-center gap-3">
            <button
              type="button"
              className="btn btn-light border"
              onClick={goBack}
              disabled={stepIndex === 0 || busy}
            >
              Back
            </button>
            <Link href="/admin/login" className="small text-body-secondary">
              Already have a website? Sign in
            </Link>
          </div>
          {step.id === "review" ? (
            <button type="button" className="btn btn-primary" onClick={submit} disabled={busy}>
              {isSubmitting ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                  Creating website…
                </>
              ) : (
                "Create Website & Open Admin"
              )}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={goNext} disabled={busy}>
              {isCheckingSlug ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                  Checking…
                </>
              ) : (
                "Next"
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
