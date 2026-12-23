"use client";

import {
  FieldNote,
  FormField,
  FormMessage,
  SubmitButton,
  keptChecked,
  keptValue,
  useFormAction,
} from "@/components/admin/form";
import { saveGeneralAction, saveSeoAction, sendTestEmailAction } from "./actions";

export function GeneralForm({
  values,
  timezones,
  languages,
  readOnly,
}: {
  values: { name: string; url: string; timezone: string; type: string; defaultLanguage: string };
  timezones: string[];
  languages: Array<{ code: string; name: string }>;
  readOnly: boolean;
}) {
  const [state, action, fieldsKey] = useFormAction(saveGeneralAction);
  return (
    <form action={action} className="u-narrow" noValidate>
      <FormMessage state={state} />
      <div className="card">
        <div className="card-header card-header-primary fw-semibold">General</div>
        <fieldset key={fieldsKey} disabled={readOnly} className="card-body u-stack">
          <FormField
            name="name"
            label="Site name"
            defaultValue={values.name}
            state={state}
            required
          />
          <FormField
            name="url"
            label="Site URL"
            defaultValue={values.url}
            disabled
            hint="Set as APP_URL in .env.local. Restart the server after changing it."
          />
          <div>
            <label htmlFor="timezone" className="form-label">
              Timezone
            </label>
            <select
              id="timezone"
              name="timezone"
              defaultValue={keptValue(state, "timezone", values.timezone)}
              className="form-select"
            >
              {timezones.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </select>
            <FieldNote state={state} name="timezone" />
          </div>
          <div>
            <label htmlFor="type" className="form-label">
              Website type
            </label>
            <select
              id="type"
              name="type"
              defaultValue={keptValue(state, "type", values.type)}
              className="form-select"
            >
              <option value="informative">Informative</option>
              <option value="ecommerce">E-commerce</option>
            </select>
            <div className="form-text">
              E-commerce adds products, orders and payments to the admin panel.
            </div>
          </div>
          <div>
            <label htmlFor="defaultLanguage" className="form-label">
              Default language
            </label>
            <select
              id="defaultLanguage"
              name="defaultLanguage"
              defaultValue={keptValue(state, "defaultLanguage", values.defaultLanguage)}
              className="form-select"
            >
              {languages.map((language) => (
                <option key={language.code} value={language.code}>
                  {language.name}
                </option>
              ))}
            </select>
            <FieldNote state={state} name="defaultLanguage" />
          </div>
        </fieldset>
        {readOnly ? null : (
          <div className="card-footer bg-white">
            <SubmitButton>Update</SubmitButton>
          </div>
        )}
      </div>
    </form>
  );
}

export function SeoForm({
  values,
  readOnly,
}: {
  values: {
    titleTemplate: string;
    defaultDescription: string;
    allowIndexing: boolean;
    googleVerification: string;
  };
  readOnly: boolean;
}) {
  const [state, action, fieldsKey] = useFormAction(saveSeoAction);
  return (
    <form action={action} className="u-narrow" noValidate>
      <FormMessage state={state} />
      <div className="card">
        <div className="card-header card-header-primary fw-semibold">SEO</div>
        <fieldset key={fieldsKey} disabled={readOnly} className="card-body u-stack">
          <FormField
            name="titleTemplate"
            label="Page title format"
            defaultValue={values.titleTemplate}
            state={state}
            required
            hint='%s is replaced by the page title, for example "%s | My Website".'
          />
          <div>
            <label htmlFor="defaultDescription" className="form-label">
              Default description
            </label>
            <textarea
              id="defaultDescription"
              name="defaultDescription"
              defaultValue={keptValue(state, "defaultDescription", values.defaultDescription)}
              rows={3}
              maxLength={300}
              className="form-control"
            />
            <FieldNote
              state={state}
              name="defaultDescription"
              hint="Used in search results for pages that have no description of their own."
            />
          </div>
          <FormField
            name="googleVerification"
            label="Google site verification code"
            defaultValue={values.googleVerification}
            state={state}
            hint="Only the code from the verification tag."
          />
          <div className="form-check form-switch">
            <input
              type="checkbox"
              role="switch"
              id="allowIndexing"
              name="allowIndexing"
              defaultChecked={keptChecked(state, "allowIndexing", values.allowIndexing)}
              className="form-check-input"
            />
            <label htmlFor="allowIndexing" className="form-check-label">
              Let search engines index this website
            </label>
            <div className="form-text">Switch off while the site is being built.</div>
          </div>
        </fieldset>
        {readOnly ? null : (
          <div className="card-footer bg-white">
            <SubmitButton>Update</SubmitButton>
          </div>
        )}
      </div>
    </form>
  );
}

export function TestEmailForm() {
  const [state, action] = useFormAction(sendTestEmailAction);
  return (
    <form action={action}>
      <FormMessage state={state} />
      <SubmitButton variant="outline">Send test email to me</SubmitButton>
    </form>
  );
}
