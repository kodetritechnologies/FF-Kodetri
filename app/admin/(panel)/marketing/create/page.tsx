import type { Metadata } from "next";
import { aiReady } from "@/lib/ai";
import { CampaignEditor } from "@/components/admin/marketing/campaign-editor";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { getEnv } from "@/lib/config/env";
import { campaignEditorData } from "@/lib/marketing/editor-data";
import { can } from "@/lib/permissions";
import { getSiteUrl } from "@/lib/site";
import { MARKETING_MENU } from "../menu";

export const metadata: Metadata = { title: "Create Marketing" };
export const dynamic = "force-dynamic";

export default async function CreateCampaignPage() {
  const admin = await requirePermission("Marketing", "create");
  const [data, siteUrl, ready] = await Promise.all([campaignEditorData(), getSiteUrl(), aiReady()]);
  return (
    <>
      <ModuleBar label="All Campaign Marketing" items={MARKETING_MENU} />
      <CampaignEditor
        aiReady={ready}
        {...data}
        paused={false}
        nextRun=""
        licenseKey={getEnv().CKEDITOR_LICENSE_KEY}
        access={{ canUpload: can(admin.access, "File", "create"), canDelete: can(admin.access, "File", "delete"), siteUrl }}
        initial={{
          id: "",
          name: "",
          channels: ["email"],
          trigger_forms: [],
          trigger_inquiry: false,
          campaign_type: "immediate",
          target_date: "",
          target_time: "09:00",
          frequency: "daily",
          repeat_days: [1, 2, 3, 4, 5],
          day_of_month: 1,
          start_date: "",
          end_date: "",
          start_time: "09:00",
          audience_forms: [],
          audience_inquiries: false,
          audience_list: "",
          email_subject: "",
          email_body: "",
          sms_message: "",
          whatsapp_message: "",
          whatsapp_attachment: null,
        }}
      />
    </>
  );
}
