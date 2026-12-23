"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import {
  installAction,
  systemCheckAction,
  testDatabaseAction,
  testRedisAction,
  type SystemCheck,
} from "@/app/install/actions";
import { CURRENCIES, LANGUAGES, PAYMENT_GATEWAYS, type GatewayId } from "@/lib/install/data";
import {
  adminSchema,
  appSchema,
  databaseSchema,
  ecommerceSchema,
  redisSchema,
  smtpSchema,
  toFieldErrors,
  websiteSchema,
  type FieldErrors,
} from "@/lib/install/schema";
import { Field, SelectField, TextField, ToggleRow } from "./fields";

interface GatewayForm {
  enabled: boolean;
  publicKey: string;
  secret: string;
}

interface FormState {
  database: {
    host: string;
    port: string;
    name: string;
    username: string;
    password: string;
    authSource: string;
  };
  redis: {
    enabled: boolean;
    host: string;
    port: string;
    db: string;
    password: string;
    keyPrefix: string;
  };
  app: { siteName: string; url: string; timezone: string };
  website: { type: "informative" | "ecommerce"; languages: string[]; defaultLanguage: string };
  ecommerce: { currency: string; gateways: Record<GatewayId, GatewayForm> };
  smtp: {
    host: string;
    port: string;
    secure: boolean;
    username: string;
    password: string;
    fromName: string;
    fromAddress: string;
    queueEnabled: boolean;
  };
  admin: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    password: string;
    confirmPassword: string;
  };
}

const emptyGateway = (): GatewayForm => ({ enabled: false, publicKey: "", secret: "" });

const initialState: FormState = {
  database: {
    host: "127.0.0.1",
    port: "27017",
    name: "",
    username: "",
    password: "",
    authSource: "admin",
  },
  redis: { enabled: true, host: "127.0.0.1", port: "6379", db: "0", password: "", keyPrefix: "" },
  app: { siteName: "", url: "", timezone: "UTC" },
  website: { type: "informative", languages: ["en"], defaultLanguage: "en" },
  ecommerce: {
    currency: "USD",
    gateways: {
      stripe: emptyGateway(),
      razorpay: emptyGateway(),
      paypal: emptyGateway(),
      phonepe: emptyGateway(),
    },
  },
  smtp: {
    host: "",
    port: "587",
    secure: false,
    username: "",
    password: "",
    fromName: "",
    fromAddress: "",
    queueEnabled: false,
  },
  admin: { firstName: "", lastName: "", email: "", phone: "", password: "", confirmPassword: "" },
};

const STEPS = [
  { id: "welcome", title: "Welcome" },
  { id: "database", title: "Database" },
  { id: "redis", title: "Redis" },
  { id: "app", title: "App settings" },
  { id: "website", title: "Website" },
  { id: "ecommerce", title: "Store" },
  { id: "smtp", title: "Email" },
  { id: "admin", title: "Admin account" },
  { id: "review", title: "Review" },
] as const;

type StepId = (typeof STEPS)[number]["id"];
type Section = Exclude<StepId, "welcome" | "review">;

const SCHEMAS = {
  database: databaseSchema,
  redis: redisSchema,
  app: appSchema,
  website: websiteSchema,
  ecommerce: ecommerceSchema,
  smtp: smtpSchema,
  admin: adminSchema,
} as const;

const DRAFT_KEY = "install-draft";

/** The draft kept in the browser tab never contains passwords or gateway secrets. */
function withoutSecrets(state: FormState): FormState {
  const gateways = {} as Record<GatewayId, GatewayForm>;
  for (const gateway of PAYMENT_GATEWAYS) {
    gateways[gateway.id] = { ...state.ecommerce.gateways[gateway.id], secret: "" };
  }
  return {
    ...state,
    database: { ...state.database, password: "" },
    redis: { ...state.redis, password: "" },
    ecommerce: { ...state.ecommerce, gateways },
    smtp: { ...state.smtp, password: "" },
    admin: { ...state.admin, password: "", confirmPassword: "" },
  };
}

type TestState = { status: "idle" | "running" | "ok" | "failed"; message?: string };

function TestResult({ state }: { state: TestState }) {
  if (state.status === "idle") return null;
  if (state.status === "running") {
    return (
      <span className="text-body-secondary">
        <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
        Testing connection…
      </span>
    );
  }
  if (state.status === "ok") {
    return (
      <span className="text-success">
        <i className="bi bi-check-circle-fill me-1" aria-hidden="true" /> Connection successful
      </span>
    );
  }
  return (
    <span className="text-danger" role="alert">
      <i className="bi bi-x-circle-fill me-1" aria-hidden="true" /> {state.message}
    </span>
  );
}

function CheckRow({ label, ok, detail, optional }: { label: string; ok: boolean; detail: string; optional?: boolean }) {
  const icon = ok ? "check-circle-fill text-success" : optional ? "exclamation-circle-fill text-warning" : "x-circle-fill text-danger";
  return (
    <li className="list-group-item d-flex justify-content-between align-items-center gap-3">
      <span className="fw-medium">
        <i className={`bi bi-${icon} me-2`} aria-hidden="true" />
        {label}
      </span>
      <span className="text-body-secondary">{detail}</span>
    </li>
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

function StepHead({ title, description }: { title: string; description: string }) {
  return (
    <div className="mb-3">
      <h2 className="h5 mb-1">{title}</h2>
      <p className="text-body-secondary mb-0">{description}</p>
    </div>
  );
}

export function InstallWizard() {
  const [form, setForm] = useState<FormState>(initialState);
  const [stepIndex, setStepIndex] = useState(0);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [system, setSystem] = useState<SystemCheck | null>(null);
  const [dbTest, setDbTest] = useState<TestState>({ status: "idle" });
  const [redisTest, setRedisTest] = useState<TestState>({ status: "idle" });
  const [installError, setInstallError] = useState("");
  const [done, setDone] = useState(false);
  const [installing, startInstall] = useTransition();

  const isStore = form.website.type === "ecommerce";
  const step = STEPS[stepIndex];

  const timezones = useMemo(() => {
    try {
      return ["UTC", ...Intl.supportedValuesOf("timeZone").filter((zone) => zone !== "UTC")];
    } catch {
      return ["UTC"];
    }
  }, []);

  // Restore the draft and pre-fill values that only the browser knows.
  useEffect(() => {
    let draft: Partial<FormState> = {};
    try {
      draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "{}");
    } catch {}
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore after hydration
    setForm((current) => {
      const merged = { ...current, ...draft } as FormState;
      return {
        ...merged,
        app: {
          ...merged.app,
          url: merged.app.url || window.location.origin,
          timezone:
            merged.app.timezone !== "UTC"
              ? merged.app.timezone
              : Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
        },
      };
    });
    systemCheckAction()
      .then(setSystem)
      .catch(() => setSystem(null));
  }, []);

  useEffect(() => {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(withoutSecrets(form)));
    } catch {}
  }, [form]);

  function update<S extends Section>(section: S, patch: Partial<FormState[S]>) {
    setForm((current) => ({ ...current, [section]: { ...current[section], ...patch } }));
    setErrors((current) => {
      const next = { ...current };
      for (const key of Object.keys(patch)) delete next[`${section}.${key}`];
      return next;
    });
    if (section === "database") setDbTest({ status: "idle" });
    if (section === "redis") setRedisTest({ status: "idle" });
  }

  function updateGateway(id: GatewayId, patch: Partial<GatewayForm>) {
    setForm((current) => ({
      ...current,
      ecommerce: {
        ...current.ecommerce,
        gateways: {
          ...current.ecommerce.gateways,
          [id]: { ...current.ecommerce.gateways[id], ...patch },
        },
      },
    }));
    setErrors((current) => {
      const next = { ...current };
      delete next[`ecommerce.gateways.${id}.publicKey`];
      return next;
    });
  }

  function validate(section: Section): boolean {
    const result = SCHEMAS[section].safeParse(form[section]);
    if (result.success) return true;
    setErrors(toFieldErrors(result.error, section));
    return false;
  }

  function nextIndex(from: number, direction: 1 | -1): number {
    let index = from + direction;
    if (STEPS[index]?.id === "ecommerce" && !isStore) index += direction;
    return Math.min(Math.max(index, 0), STEPS.length - 1);
  }

  function goNext() {
    if (step.id !== "welcome" && step.id !== "review" && !validate(step.id)) return;
    if (step.id === "redis" && !form.redis.enabled && form.smtp.queueEnabled) {
      update("smtp", { queueEnabled: false });
    }
    setErrors({});
    setStepIndex(nextIndex(stepIndex, 1));
  }

  function goBack() {
    setErrors({});
    setInstallError("");
    setStepIndex(nextIndex(stepIndex, -1));
  }

  async function runDbTest() {
    if (!validate("database")) return;
    setDbTest({ status: "running" });
    const result = await testDatabaseAction(form.database).catch(() => ({
      ok: false,
      error: "The test could not be run. Please try again.",
    }));
    setDbTest(result.ok ? { status: "ok" } : { status: "failed", message: result.error });
  }

  async function runRedisTest() {
    if (!validate("redis")) return;
    setRedisTest({ status: "running" });
    const result = await testRedisAction(form.redis).catch(() => ({
      ok: false,
      error: "The test could not be run. Please try again.",
    }));
    setRedisTest(result.ok ? { status: "ok" } : { status: "failed", message: result.error });
  }

  function install() {
    setInstallError("");
    startInstall(async () => {
      const result = await installAction(form).catch(() => ({
        ok: false,
        error: "The server could not be reached. Please try again.",
        fieldErrors: undefined,
      }));
      if (result.ok) {
        try {
          sessionStorage.removeItem(DRAFT_KEY);
        } catch {}
        setDone(true);
        return;
      }
      setInstallError(result.error || "Installation failed.");
      if (result.fieldErrors) {
        setErrors(result.fieldErrors);
        // Jump to the first step that has a problem.
        const firstSection = Object.keys(result.fieldErrors)[0]?.split(".")[0];
        const target = STEPS.findIndex((s) => s.id === firstSection);
        if (target > 0) setStepIndex(target);
      }
    });
  }

  if (done) {
    return (
      <div className="card shadow mx-auto text-center" style={{ maxWidth: 560 }}>
        <div className="card-body p-4">
          <i className="bi bi-check-circle-fill text-success" style={{ fontSize: "3rem" }} aria-hidden="true" />
          <h1 className="h4 mt-2">Installation complete</h1>
          <p className="text-body-secondary">
            Your website is set up. The admin account <strong>{form.admin.email.trim().toLowerCase()}</strong> is ready.
          </p>
          <p className="text-body-secondary small">The setup wizard is now switched off and cannot be opened again.</p>
          {/* A full page load on purpose: the install gate is checked on the server. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/admin/login" className="btn btn-primary">
            Go to admin sign in
          </a>
        </div>
      </div>
    );
  }

  const visibleSteps = STEPS.filter((s) => s.id !== "ecommerce" || isStore);
  const position = visibleSteps.findIndex((s) => s.id === step.id);
  const blocked = step.id === "welcome" && system !== null && (!system.nodeOk || !system.writable);

  return (
    <div className="mx-auto" style={{ maxWidth: 820 }}>
      <ol className="setup-steps" aria-label="Setup progress">
        {visibleSteps.map((s, index) => (
          <li
            key={s.id}
            aria-current={s.id === step.id ? "step" : undefined}
            className={s.id === step.id ? "is-current" : index < position ? "is-done" : ""}
          >
            <span>{index + 1}</span>
            <span>{s.title}</span>
          </li>
        ))}
      </ol>

      <div className="card shadow">
        <div className="card-body p-4">
          {step.id === "welcome" && (
            <>
              <StepHead
                title="Welcome to Standalone"
                description="This wizard connects your database, sets up your website and creates the admin account. It takes a few minutes."
              />
              <h3 className="h6">System check</h3>
              {system === null ? (
                <p className="text-body-secondary">
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                  Checking your server…
                </p>
              ) : (
                <ul className="list-group">
                  <CheckRow label="Node.js 20 or newer" ok={system.nodeOk} detail={`v${system.nodeVersion}`} />
                  <CheckRow label="Project folder is writable" ok={system.writable} detail={system.writable ? "Writable" : "Not writable"} />
                  <CheckRow label="MongoDB on this server" ok={system.mongoReachable} optional detail={system.mongoReachable ? "Found on port 27017" : "Not found — use a remote host"} />
                  <CheckRow label="Redis on this server" ok={system.redisReachable} optional detail={system.redisReachable ? "Found on port 6379" : "Not found — remote host or skip"} />
                </ul>
              )}
              {blocked && (
                <div className="alert alert-danger mt-3 mb-0" role="alert">
                  <div className="fw-semibold">Setup cannot continue</div>
                  Fix the failed checks above, then reload this page.
                </div>
              )}
            </>
          )}

          {step.id === "database" && (
            <div className="u-stack">
              <StepHead title="Database" description="MongoDB connection used to store all website data." />
              <div className="row g-3">
                <div className="col-sm-8">
                  <TextField id="db-host" label="Host" required value={form.database.host} error={errors["database.host"]} onChange={(v) => update("database", { host: v })} />
                </div>
                <div className="col-sm-4">
                  <TextField id="db-port" label="Port" required type="number" value={form.database.port} error={errors["database.port"]} onChange={(v) => update("database", { port: v })} />
                </div>
              </div>
              <TextField id="db-name" label="Database name" required placeholder="my_website" value={form.database.name} error={errors["database.name"]} hint="It is created automatically if it does not exist." onChange={(v) => update("database", { name: v })} />
              <div className="u-grid-3">
                <TextField id="db-user" label="Username" value={form.database.username} error={errors["database.username"]} hint="Leave empty if not required." onChange={(v) => update("database", { username: v })} />
                <TextField id="db-pass" label="Password" type="password" autoComplete="new-password" value={form.database.password} error={errors["database.password"]} onChange={(v) => update("database", { password: v })} />
                <TextField id="db-auth" label="Auth database" value={form.database.authSource} error={errors["database.authSource"]} onChange={(v) => update("database", { authSource: v })} />
              </div>
              <div className="d-flex flex-wrap align-items-center gap-3">
                <button type="button" className="btn btn-outline-primary" onClick={runDbTest} disabled={dbTest.status === "running"}>
                  Test connection
                </button>
                <TestResult state={dbTest} />
              </div>
            </div>
          )}

          {step.id === "redis" && (
            <div className="u-stack">
              <StepHead title="Redis" description="Used for caching, background jobs and scheduled tasks. Recommended for every live website." />
              <ToggleRow id="redis-enabled" label="Use Redis" description="Without Redis the site still works, but background jobs, the email queue and scheduled tasks are switched off." checked={form.redis.enabled} onChange={(v) => update("redis", { enabled: v })} />
              {form.redis.enabled && (
                <>
                  <div className="row g-3">
                    <div className="col-sm-6">
                      <TextField id="redis-host" label="Host" required value={form.redis.host} error={errors["redis.host"]} onChange={(v) => update("redis", { host: v })} />
                    </div>
                    <div className="col-sm-3">
                      <TextField id="redis-port" label="Port" required type="number" value={form.redis.port} error={errors["redis.port"]} onChange={(v) => update("redis", { port: v })} />
                    </div>
                    <div className="col-sm-3">
                      <TextField id="redis-db" label="Database no." required type="number" value={form.redis.db} error={errors["redis.db"]} onChange={(v) => update("redis", { db: v })} />
                    </div>
                  </div>
                  <div className="u-grid-2">
                    <TextField id="redis-pass" label="Password" type="password" autoComplete="new-password" value={form.redis.password} error={errors["redis.password"]} hint="Leave empty if not required." onChange={(v) => update("redis", { password: v })} />
                    <TextField id="redis-prefix" label="Key prefix" value={form.redis.keyPrefix} error={errors["redis.keyPrefix"]} hint="Leave empty to generate one. Keeps this site's keys apart from others on the same Redis." onChange={(v) => update("redis", { keyPrefix: v })} />
                  </div>
                  <div className="d-flex flex-wrap align-items-center gap-3">
                    <button type="button" className="btn btn-outline-primary" onClick={runRedisTest} disabled={redisTest.status === "running"}>
                      Test connection
                    </button>
                    <TestResult state={redisTest} />
                  </div>
                </>
              )}
            </div>
          )}

          {step.id === "app" && (
            <div className="u-stack">
              <StepHead title="App settings" description="Basic details of your website. You can change them later in the admin panel." />
              <TextField id="app-name" label="Site name" required placeholder="My Website" value={form.app.siteName} error={errors["app.siteName"]} onChange={(v) => update("app", { siteName: v })} />
              <TextField id="app-url" label="Site URL" required type="url" placeholder="https://www.example.com" value={form.app.url} error={errors["app.url"]} hint="The public address of this website, without a trailing slash." onChange={(v) => update("app", { url: v })} />
              <SelectField id="app-timezone" label="Timezone" required value={form.app.timezone} error={errors["app.timezone"]} options={timezones.map((zone) => ({ value: zone, label: zone }))} onChange={(v) => update("app", { timezone: v })} />
            </div>
          )}

          {step.id === "website" && (
            <div className="u-stack">
              <StepHead title="Website" description="Choose what kind of website this is and which languages it uses." />
              <fieldset>
                <legend className="form-label fs-6">Website type</legend>
                <div className="u-grid-2">
                  {(
                    [
                      ["informative", "Informative", "Pages, blog, forms and custom content."],
                      ["ecommerce", "E-commerce", "Everything in Informative, plus products, orders and payments."],
                    ] as const
                  ).map(([value, title, description]) => (
                    <label key={value} className={`choice-card ${form.website.type === value ? "is-selected" : ""}`}>
                      <input type="radio" name="website-type" className="visually-hidden" checked={form.website.type === value} onChange={() => update("website", { type: value })} />
                      <span className="d-block fw-semibold">{title}</span>
                      <span className="d-block text-body-secondary small">{description}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <Field id="website-languages" label="Languages" required error={errors["website.languages"]}>
                <div id="website-languages" className="u-grid-3">
                  {LANGUAGES.map((language) => {
                    const checked = form.website.languages.includes(language.code);
                    return (
                      <div key={language.code} className="form-check border rounded py-2 ps-5 pe-2 mb-0">
                        <input
                          type="checkbox"
                          id={`lang-${language.code}`}
                          className="form-check-input"
                          checked={checked}
                          onChange={() => {
                            const languages = checked
                              ? form.website.languages.filter((code) => code !== language.code)
                              : [...form.website.languages, language.code];
                            const defaultLanguage = languages.includes(form.website.defaultLanguage)
                              ? form.website.defaultLanguage
                              : (languages[0] ?? "");
                            update("website", { languages, defaultLanguage });
                          }}
                        />
                        <label htmlFor={`lang-${language.code}`} className="form-check-label">
                          {language.name}
                        </label>
                      </div>
                    );
                  })}
                </div>
              </Field>

              <SelectField
                id="website-default-language"
                label="Default language"
                required
                value={form.website.defaultLanguage}
                error={errors["website.defaultLanguage"]}
                options={LANGUAGES.filter((l) => form.website.languages.includes(l.code)).map((l) => ({ value: l.code, label: l.name }))}
                onChange={(v) => update("website", { defaultLanguage: v })}
              />
            </div>
          )}

          {step.id === "ecommerce" && (
            <div className="u-stack">
              <StepHead title="Store" description="Currency and payment gateways. Gateways can also be added later." />
              <SelectField id="store-currency" label="Store currency" required value={form.ecommerce.currency} error={errors["ecommerce.currency"]} options={CURRENCIES.map((c) => ({ value: c.code, label: `${c.name} (${c.code} ${c.symbol})` }))} onChange={(v) => update("ecommerce", { currency: v })} />
              {PAYMENT_GATEWAYS.map((gateway) => {
                const value = form.ecommerce.gateways[gateway.id];
                return (
                  <div key={gateway.id} className="u-stack">
                    <ToggleRow id={`gw-${gateway.id}`} label={gateway.name} checked={value.enabled} onChange={(v) => updateGateway(gateway.id, { enabled: v })} />
                    {value.enabled && (
                      <div className="u-grid-2">
                        <TextField id={`gw-${gateway.id}-public`} label={gateway.publicLabel} required value={value.publicKey} error={errors[`ecommerce.gateways.${gateway.id}.publicKey`]} onChange={(v) => updateGateway(gateway.id, { publicKey: v })} />
                        <TextField id={`gw-${gateway.id}-secret`} label={gateway.secretLabel} required type="password" autoComplete="new-password" value={value.secret} hint="Stored encrypted." onChange={(v) => updateGateway(gateway.id, { secret: v })} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {step.id === "smtp" && (
            <div className="u-stack">
              <StepHead title="Email" description="SMTP details for sending emails such as password resets. You can skip this and set it up later." />
              <div className="row g-3">
                <div className="col-sm-8">
                  <TextField id="smtp-host" label="SMTP host" placeholder="smtp.example.com" value={form.smtp.host} error={errors["smtp.host"]} onChange={(v) => update("smtp", { host: v })} />
                </div>
                <div className="col-sm-4">
                  <TextField id="smtp-port" label="Port" type="number" value={form.smtp.port} error={errors["smtp.port"]} onChange={(v) => update("smtp", { port: v })} />
                </div>
              </div>
              <div className="u-grid-2">
                <TextField id="smtp-user" label="Username" value={form.smtp.username} error={errors["smtp.username"]} onChange={(v) => update("smtp", { username: v })} />
                <TextField id="smtp-pass" label="Password" type="password" autoComplete="new-password" value={form.smtp.password} error={errors["smtp.password"]} onChange={(v) => update("smtp", { password: v })} />
              </div>
              <div className="u-grid-2">
                <TextField id="smtp-from-name" label="Sender name" placeholder={form.app.siteName} value={form.smtp.fromName} error={errors["smtp.fromName"]} onChange={(v) => update("smtp", { fromName: v })} />
                <TextField id="smtp-from-address" label="Sender email" type="email" placeholder="no-reply@example.com" value={form.smtp.fromAddress} error={errors["smtp.fromAddress"]} onChange={(v) => update("smtp", { fromAddress: v })} />
              </div>
              <ToggleRow id="smtp-secure" label="Use SSL/TLS" description="Turn on for port 465. Leave off for port 587 (STARTTLS)." checked={form.smtp.secure} onChange={(v) => update("smtp", { secure: v })} />
              <ToggleRow id="smtp-queue" label="Send emails through the queue" description={form.redis.enabled ? "Emails are sent in the background and retried if they fail." : "Needs Redis. Go back to the Redis step and enable it first."} checked={form.smtp.queueEnabled && form.redis.enabled} disabled={!form.redis.enabled} onChange={(v) => update("smtp", { queueEnabled: v })} />
            </div>
          )}

          {step.id === "admin" && (
            <div className="u-stack">
              <StepHead title="Admin account" description="The main account for the admin panel. It has full access." />
              <div className="u-grid-2">
                <TextField id="admin-first" label="First name" required autoComplete="given-name" value={form.admin.firstName} error={errors["admin.firstName"]} onChange={(v) => update("admin", { firstName: v })} />
                <TextField id="admin-last" label="Last name" autoComplete="family-name" value={form.admin.lastName} error={errors["admin.lastName"]} onChange={(v) => update("admin", { lastName: v })} />
              </div>
              <div className="u-grid-2">
                <TextField id="admin-email" label="Email" required type="email" autoComplete="email" value={form.admin.email} error={errors["admin.email"]} onChange={(v) => update("admin", { email: v })} />
                <TextField id="admin-phone" label="Phone" type="tel" autoComplete="tel" value={form.admin.phone} error={errors["admin.phone"]} onChange={(v) => update("admin", { phone: v })} />
              </div>
              <div className="u-grid-2">
                <TextField id="admin-password" label="Password" required type="password" autoComplete="new-password" value={form.admin.password} error={errors["admin.password"]} hint="At least 8 characters, with a letter and a number." onChange={(v) => update("admin", { password: v })} />
                <TextField id="admin-confirm" label="Confirm password" required type="password" autoComplete="new-password" value={form.admin.confirmPassword} error={errors["admin.confirmPassword"]} onChange={(v) => update("admin", { confirmPassword: v })} />
              </div>
            </div>
          )}

          {step.id === "review" && (
            <div className="u-stack">
              <StepHead title="Review and install" description="Check the details below. Passwords and secret keys are not shown." />
              <ReviewBlock
                title="Database"
                rows={[
                  ["Host", `${form.database.host}:${form.database.port}`],
                  ["Database", form.database.name],
                  ["Username", form.database.username || "None"],
                ]}
              />
              <ReviewBlock
                title="Redis"
                rows={
                  form.redis.enabled
                    ? [
                        ["Host", `${form.redis.host}:${form.redis.port}`],
                        ["Database no.", form.redis.db],
                        ["Key prefix", form.redis.keyPrefix || "Generated automatically"],
                      ]
                    : [["Status", "Not used"]]
                }
              />
              <ReviewBlock
                title="Website"
                rows={[
                  ["Site name", form.app.siteName],
                  ["Site URL", form.app.url],
                  ["Timezone", form.app.timezone],
                  ["Type", isStore ? "E-commerce" : "Informative"],
                  ["Languages", form.website.languages.join(", ")],
                  ["Default language", form.website.defaultLanguage],
                ]}
              />
              {isStore && (
                <ReviewBlock
                  title="Store"
                  rows={[
                    ["Currency", form.ecommerce.currency],
                    [
                      "Payment gateways",
                      PAYMENT_GATEWAYS.filter((g) => form.ecommerce.gateways[g.id].enabled)
                        .map((g) => g.name)
                        .join(", ") || "None yet",
                    ],
                  ]}
                />
              )}
              <ReviewBlock
                title="Email"
                rows={
                  form.smtp.host
                    ? [
                        ["SMTP host", `${form.smtp.host}:${form.smtp.port}`],
                        ["Sender", `${form.smtp.fromName || form.app.siteName} <${form.smtp.fromAddress}>`],
                        ["Queue", form.smtp.queueEnabled && form.redis.enabled ? "On" : "Off"],
                      ]
                    : [["Status", "Not set up — emails will not be sent"]]
                }
              />
              <ReviewBlock
                title="Admin account"
                rows={[
                  ["Name", `${form.admin.firstName} ${form.admin.lastName}`.trim()],
                  ["Email", form.admin.email],
                ]}
              />
              {installError && (
                <div className="alert alert-danger mb-0" role="alert">
                  <div className="fw-semibold">Installation did not finish</div>
                  {installError}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="card-footer bg-white d-flex justify-content-between gap-3 py-3">
          <button type="button" className="btn btn-light border" onClick={goBack} disabled={stepIndex === 0 || installing}>
            Back
          </button>
          {step.id === "review" ? (
            <button type="button" className="btn btn-primary" onClick={install} disabled={installing}>
              {installing ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                  Installing…
                </>
              ) : (
                "Install"
              )}
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={goNext} disabled={blocked || (step.id === "welcome" && system === null)}>
              {step.id === "welcome" ? "Get started" : "Next"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
