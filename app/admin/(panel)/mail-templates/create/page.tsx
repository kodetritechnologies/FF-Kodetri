import type { Metadata } from "next";
import { aiReady } from "@/lib/ai";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { mailTemplateTypes } from "../actions";
import { MAIL_TEMPLATE_MENU } from "../menu";
import { MailTemplateForm } from "../template-form";

export const metadata: Metadata = { title: "Create Mail Template" };

export default async function CreateMailTemplatePage() {
  await requirePermission("MailTemplate", "create");
  return (
    <>
      <ModuleBar label="Create Mail Template" items={MAIL_TEMPLATE_MENU} />
      <MailTemplateForm
        aiReady={await aiReady()} types={await mailTemplateTypes()} />
    </>
  );
}
