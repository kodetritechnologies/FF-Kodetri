import type { Metadata } from "next";
import { aiReady } from "@/lib/ai";
import { FormBuilder } from "@/components/admin/form-builder/builder";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { recaptchaKeys } from "@/lib/credentials";
import { getDefaultCurrency, listCurrencies } from "@/lib/currency";
import { connectDb } from "@/lib/db";
import { distinctValues } from "@/lib/master/common";
import { Category } from "@/models/Category";
import { FORM_MENU } from "../menu";

export const metadata: Metadata = { title: "Create Form" };
export const dynamic = "force-dynamic";

export default async function CreateFormPage() {
  const admin = await requirePermission("Form", "create");
  await connectDb();
  const [currencies, defaultCurrency, categoryTypes] = await Promise.all([
    listCurrencies(),
    getDefaultCurrency(),
    distinctValues(Category, "type", ["tour", "product", "blog"]),
  ]);
  return (
    <>
      <ModuleBar label="All FormBuilder" items={FORM_MENU} />
      <FormBuilder
        aiReady={await aiReady()}
        currencies={currencies.map((c) => c.code)}
        currencySymbols={Object.fromEntries(currencies.map((c) => [c.code, c.symbol]))}
        defaultCurrency={defaultCurrency.code}
        categoryTypes={categoryTypes}
        initial={{
          id: "",
          name: "",
          slug: "",
          emails: admin.email,
          send_email_to_visitor: false,
          hide_label: false,
          form_id: "",
          form_class: "",
          success_message: "Form submitted successfully!",
        }}
        initialRows={[]}
        recaptchaReady={Boolean(await recaptchaKeys())}
        emailTab={false}
      />
    </>
  );
}
