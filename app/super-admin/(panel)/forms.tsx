"use client";

import { useState } from "react";
import { FormField, FormMessage, SubmitButton, useFormAction } from "@/components/admin/form";
import type { FormState } from "@/lib/form-state";

export function SuperActionForm({
  action,
  submitLabel,
  submitVariant = "default",
  children,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
  submitLabel: string;
  submitVariant?: "default" | "outline" | "destructive" | "secondary" | "success";
  children: (state: FormState) => React.ReactNode;
}) {
  const [state, formAction, fieldsKey] = useFormAction(action);
  return (
    <form action={formAction} noValidate>
      <FormMessage state={state} />
      <div key={fieldsKey} className="u-stack">
        {children(state)}
      </div>
      <div className="mt-3">
        <SubmitButton variant={submitVariant}>{submitLabel}</SubmitButton>
      </div>
    </form>
  );
}

export function CreateAdminForm({
  websites,
  defaultWebsiteId,
  action,
}: {
  websites: Array<{ id: string; name: string; domain: string }>;
  defaultWebsiteId?: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  return (
    <SuperActionForm action={action} submitLabel="Create Admin">
      {(state) => (
        <>
          <div>
            <label htmlFor="websiteId" className="form-label">
              Website <span className="text-danger">*</span>
            </label>
            <select
              id="websiteId"
              name="websiteId"
              defaultValue={defaultWebsiteId || websites[0]?.id || ""}
              className="form-select"
              required
            >
              {websites.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name} ({w.domain})
                </option>
              ))}
            </select>
            {state.fieldErrors?.websiteId ? (
              <div className="invalid-feedback d-block">{state.fieldErrors.websiteId}</div>
            ) : null}
          </div>
          <div className="u-grid-2">
            <FormField name="first_name" label="First name" state={state} required />
            <FormField name="last_name" label="Last name" state={state} />
          </div>
          <FormField name="email" label="Email" type="email" state={state} required />
          <FormField name="password" label="Password" type="password" state={state} required />
          <FormField name="phone" label="Phone" state={state} />
          <div className="form-check">
            <input type="checkbox" id="is_primary" name="is_primary" className="form-check-input" />
            <label htmlFor="is_primary" className="form-check-label">
              Make primary admin of this website
            </label>
          </div>
        </>
      )}
    </SuperActionForm>
  );
}

export function EditAdminForm({
  admin,
  action,
}: {
  admin: { id: string; firstName: string; lastName: string; phone: string };
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  return (
    <SuperActionForm action={action} submitLabel="Save changes">
      {(state) => (
        <>
          <input type="hidden" name="id" value={admin.id} />
          <div className="u-grid-2">
            <FormField name="first_name" label="First name" defaultValue={admin.firstName} state={state} required />
            <FormField name="last_name" label="Last name" defaultValue={admin.lastName} state={state} />
          </div>
          <FormField name="phone" label="Phone" defaultValue={admin.phone} state={state} />
        </>
      )}
    </SuperActionForm>
  );
}

export function ResetPasswordForm({
  id,
  action,
}: {
  id: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  return (
    <SuperActionForm action={action} submitLabel="Reset password" submitVariant="outline">
      {(state) => (
        <>
          <input type="hidden" name="id" value={id} />
          <FormField name="password" label="New password" type="password" state={state} required />
        </>
      )}
    </SuperActionForm>
  );
}

export function SuperCreateWebsiteForm({
  themes,
  timezones,
  currencies,
  defaultAdmin,
  rootDomain,
  action,
}: {
  themes: Array<{ id: string; name: string }>;
  timezones: string[];
  currencies: Array<{ code: string; name: string }>;
  defaultAdmin?: { firstName: string; lastName: string; email: string; phone: string };
  rootDomain: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  return (
    <SuperActionForm action={action} submitLabel="Create Website">
      {(state) => (
        <>
          <div>
            <label htmlFor="name" className="form-label">
              Website name <span className="text-danger">*</span>
            </label>
            <input
              id="name"
              name="name"
              className={`form-control ${state.fieldErrors?.name ? "is-invalid" : ""}`}
              value={name}
              onChange={(e) => {
                const v = e.currentTarget.value;
                setName(v);
                if (!slugTouched) {
                  setSlug(
                    v
                      .toLowerCase()
                      .replace(/[^a-z0-9-]+/g, "-")
                      .replace(/^-+|-+$/g, "")
                      .slice(0, 63),
                  );
                }
              }}
              required
            />
            {state.fieldErrors?.name ? (
              <div className="invalid-feedback d-block">{state.fieldErrors.name}</div>
            ) : null}
          </div>

          <div>
            <label htmlFor="slug" className="form-label">
              Subdomain slug <span className="text-danger">*</span>
            </label>
            <div className="input-group">
              <input
                id="slug"
                name="slug"
                className="form-control"
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.currentTarget.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                }}
                placeholder="my-site"
                required
              />
              <span className="input-group-text">.{rootDomain}</span>
            </div>
            {state.fieldErrors?.slug ? (
              <div className="invalid-feedback d-block">{state.fieldErrors.slug}</div>
            ) : null}
          </div>

          <div className="u-grid-2">
            <div>
              <label htmlFor="type" className="form-label">
                Website type
              </label>
              <select id="type" name="type" defaultValue="informative" className="form-select">
                <option value="informative">Informative / CMS</option>
                <option value="ecommerce">E-Commerce Store</option>
              </select>
            </div>
            <div>
              <label htmlFor="theme" className="form-label">
                Theme
              </label>
              <select id="theme" name="theme" defaultValue={themes[0]?.id ?? ""} className="form-select">
                <option value="">Built-in Design (no theme)</option>
                {themes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.id})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="u-grid-2">
            <div>
              <label htmlFor="timezone" className="form-label">
                Timezone
              </label>
              <select id="timezone" name="timezone" defaultValue="UTC" className="form-select">
                {timezones.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="currencyCode" className="form-label">
                Default currency
              </label>
              <select id="currencyCode" name="currencyCode" defaultValue="USD" className="form-select">
                {currencies.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <hr className="my-2" />
          <div className="fw-semibold small text-uppercase text-body-secondary">
            Primary Website Admin
          </div>

          <div className="u-grid-2">
            <FormField
              name="adminFirstName"
              label="First name"
              defaultValue={defaultAdmin?.firstName ?? ""}
              state={state}
              required
            />
            <FormField
              name="adminLastName"
              label="Last name"
              defaultValue={defaultAdmin?.lastName ?? ""}
              state={state}
            />
          </div>
          <div className="u-grid-2">
            <FormField
              name="adminEmail"
              label="Admin email"
              type="email"
              defaultValue={defaultAdmin?.email ?? ""}
              state={state}
              required
            />
            <FormField
              name="adminPhone"
              label="Phone"
              defaultValue={defaultAdmin?.phone ?? ""}
              state={state}
            />
          </div>
          <FormField
            name="adminPassword"
            label={
              defaultAdmin?.email
                ? "Admin password (leave blank to reuse existing admin password)"
                : "Admin password"
            }
            type="password"
            state={state}
            required={!defaultAdmin?.email}
          />

          <div className="form-check">
            <input
              type="checkbox"
              id="importSample"
              name="importSample"
              className="form-check-input"
              defaultChecked
            />
            <label htmlFor="importSample" className="form-check-label">
              Import theme sample pages & menus when available
            </label>
          </div>
        </>
      )}
    </SuperActionForm>
  );
}

export function SuperEditWebsiteForm({
  website,
  admins,
  action,
}: {
  website: { id: string; name: string; adminId: string; status: string };
  admins: Array<{ id: string; name: string; email: string }>;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  return (
    <SuperActionForm action={action} submitLabel="Update Website">
      {(state) => (
        <>
          <input type="hidden" name="id" value={website.id} />
          <FormField name="name" label="Website name" defaultValue={website.name} state={state} required />
          <div className="u-grid-2">
            {admins.length > 0 ? (
              <div>
                <label htmlFor="adminId" className="form-label">
                  Primary Admin
                </label>
                <select id="adminId" name="adminId" defaultValue={website.adminId} className="form-select">
                  {admins.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({a.email})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <label htmlFor="status" className="form-label">
                Status
              </label>
              <select id="status" name="status" defaultValue={website.status} className="form-select">
                <option value="active">Active</option>
                <option value="draft">Draft</option>
                <option value="suspended">Suspended</option>
              </select>
            </div>
          </div>
        </>
      )}
    </SuperActionForm>
  );
}

export function AddDomainForm({
  websiteId,
  action,
}: {
  websiteId: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  return (
    <SuperActionForm action={action} submitLabel="Add custom domain">
      {(state) => (
        <>
          <input type="hidden" name="websiteId" value={websiteId} />
          <FormField
            name="domain"
            label="Custom domain"
            placeholder="example.com"
            state={state}
            required
          />
        </>
      )}
    </SuperActionForm>
  );
}

export function AccountProfileForm({
  name,
  email,
  action,
}: {
  name: string;
  email: string;
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  return (
    <SuperActionForm action={action} submitLabel="Save profile">
      {(state) => (
        <>
          <FormField name="name" label="Name" defaultValue={name} state={state} required />
          <div>
            <label className="form-label">Email</label>
            <input className="form-control" value={email} disabled />
          </div>
        </>
      )}
    </SuperActionForm>
  );
}

export function ChangePasswordForm({
  action,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  return (
    <SuperActionForm action={action} submitLabel="Change password">
      {(state) => (
        <>
          <FormField name="currentPassword" label="Current password" type="password" state={state} required />
          <FormField name="newPassword" label="New password" type="password" state={state} required />
          <FormField name="confirmPassword" label="Confirm password" type="password" state={state} required />
        </>
      )}
    </SuperActionForm>
  );
}

export function AddSuperAdminForm({
  action,
}: {
  action: (prev: FormState, formData: FormData) => Promise<FormState>;
}) {
  return (
    <SuperActionForm action={action} submitLabel="Add Super Admin">
      {(state) => (
        <>
          <FormField name="name" label="Name" state={state} required />
          <FormField name="email" label="Email" type="email" state={state} required />
          <FormField name="password" label="Password" type="password" state={state} required />
        </>
      )}
    </SuperActionForm>
  );
}
