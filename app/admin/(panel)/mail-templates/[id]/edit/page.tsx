import type { Metadata } from "next";
import { aiReady } from "@/lib/ai";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { MailTemplate } from "@/models/MailTemplate";
import { mailTemplateTypes } from "../../actions";
import { MAIL_TEMPLATE_MENU } from "../../menu";
import { MailTemplateForm } from "../../template-form";

export const metadata: Metadata = { title: "Edit Mail Template" };

export default async function EditMailTemplatePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("MailTemplate", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const template = await MailTemplate.findOne({ _id: id, deleted_at: null }).lean();
  if (!template) notFound();

  return (
    <>
      <ModuleBar label="Edit Mail Template" items={MAIL_TEMPLATE_MENU} />
      <Flash
        params={await searchParams}
        messages={{
          created: `Mail Template "${template.title}" created successfully!`,
          updated: `Mail Template "${template.title}" updated successfully!`,
        }}
      />
      <MailTemplateForm
        aiReady={await aiReady()}
        types={await mailTemplateTypes()}
        template={{
          id,
          title: template.title,
          type: template.type,
          subject: template.subject,
          content: template.content,
          status: template.status,
        }}
      />
    </>
  );
}
