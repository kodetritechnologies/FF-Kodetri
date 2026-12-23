import type { Metadata } from "next";
import { aiReady } from "@/lib/ai";
import { notFound } from "next/navigation";
import { FormBuilder } from "@/components/admin/form-builder/builder";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { recaptchaKeys } from "@/lib/credentials";
import { getDefaultCurrency, listCurrencies } from "@/lib/currency";
import { connectDb } from "@/lib/db";
import type { FormRow } from "@/lib/forms/fields";
import { distinctValues } from "@/lib/master/common";
import { Category } from "@/models/Category";
import { Form } from "@/models/Form";
import { FORM_MENU } from "../../menu";

export const metadata: Metadata = { title: "Edit Form" };
export const dynamic = "force-dynamic";

export default async function EditFormPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("Form", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const [form, currencies, defaultCurrency, categoryTypes] = await Promise.all([
    Form.findOne({ _id: id, deleted_at: null }).lean(),
    listCurrencies(),
    getDefaultCurrency(),
    distinctValues(Category, "type", ["tour", "product", "blog"]),
  ]);
  if (!form) notFound();
  return (
    <>
      <ModuleBar label="All FormBuilder" items={FORM_MENU} />
      <FormBuilder
        aiReady={await aiReady()}
        currencies={currencies.map((c) => c.code)}
        currencySymbols={Object.fromEntries(currencies.map((c) => [c.code, c.symbol]))}
        defaultCurrency={defaultCurrency.code}
        categoryTypes={categoryTypes}
        key={String(form.updated_at)}
        initial={{
          id,
          name: form.name,
          slug: form.slug,
          emails: (form.emails ?? []).join(", "),
          send_email_to_visitor: form.send_email_to_visitor,
          hide_label: form.hide_label,
          form_id: form.form_id,
          form_class: form.form_class,
          success_message: form.success_message,
        }}
        initialRows={(form.content as FormRow[]) ?? []}
        recaptchaReady={Boolean(await recaptchaKeys())}
        emailTab={form.send_email_to_visitor}
      />
    </>
  );
}
