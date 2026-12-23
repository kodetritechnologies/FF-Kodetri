import type { Metadata } from "next";
import { aiReady } from "@/lib/ai";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { allFields, fieldKey, fieldLabel, VALUE_TYPES, type FormRow } from "@/lib/forms/fields";
import { Form } from "@/models/Form";
import { FORM_MENU } from "../../menu";
import { EmailForms } from "./email-forms";

export const metadata: Metadata = { title: "Main Email / Visitor Email" };
export const dynamic = "force-dynamic";

export default async function FormEmailsPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("Form", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const form = await Form.findOne({ _id: id, deleted_at: null }).lean();
  if (!form) notFound();
  const fields = allFields((form.content as FormRow[]) ?? [])
    .filter((field) => VALUE_TYPES.includes(field.type))
    .map((field) => ({ key: fieldKey(field), label: fieldLabel(field) }));
  return (
    <>
      <ModuleBar label="All FormBuilder" items={FORM_MENU} />
      <EmailForms
        aiReady={await aiReady()}
        id={id}
        formName={form.name}
        visitorEnabled={form.send_email_to_visitor}
        fields={fields}
        admin={{
          to: form.adminEmail?.to ?? "",
          subject: form.adminEmail?.subject ?? "",
          body: form.adminEmail?.body ?? "",
        }}
        customer={{
          subject: form.customerEmail?.subject ?? "",
          body: form.customerEmail?.body ?? "",
        }}
        defaultTo={(form.emails ?? []).join(", ")}
      />
    </>
  );
}
