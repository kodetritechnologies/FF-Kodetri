import { recaptchaKeys } from "@/lib/credentials";
import { currencySymbolMap, getDefaultCurrency, listCurrencies } from "@/lib/currency";
import { connectDb } from "@/lib/db";
import { allFields, type FormRow } from "@/lib/forms/fields";
import { resolveFormRows } from "@/lib/forms/resolve";
import { Form } from "@/models/Form";
import { BuiltForm } from "./built-form";

/** [forms slug="..."] and the Form block: a Form Builder form, or nothing if it does not exist. */
export async function SiteForm({ slug, submitClass }: { slug: string; submitClass?: string }) {
  if (!/^[a-z0-9-]{1,120}$/.test(slug)) return null;
  await connectDb();
  const [form, defaultCurrency, currencies] = await Promise.all([
    Form.findOne({ slug, deleted_at: null }).lean(),
    getDefaultCurrency(),
    listCurrencies(),
  ]);
  if (!form) return null;
  const rows = await resolveFormRows((form.content as FormRow[]) ?? []);
  const captcha = allFields(rows).find((field) => field.type === "captcha");
  const keys = captcha ? await recaptchaKeys() : null;
  return (
    <BuiltForm
      form={{
        slug: form.slug,
        wrapperId: form.form_id,
        wrapperClass: form.form_class,
        hideLabels: form.hide_label,
        rows,
        captcha: Boolean(captcha && keys),
        captchaAction: captcha?.captcha_action ?? "submit",
        defaultCurrency: defaultCurrency.code,
        currencySymbols: currencySymbolMap(currencies),
        submitClass,
      }}
    />
  );
}
