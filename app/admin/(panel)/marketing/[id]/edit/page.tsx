import type { Metadata } from "next";
import { aiReady } from "@/lib/ai";
import { notFound } from "next/navigation";
import { CampaignEditor } from "@/components/admin/marketing/campaign-editor";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { campaignEditorData } from "@/lib/marketing/editor-data";
import type { CampaignInput } from "@/lib/marketing/types";
import { can } from "@/lib/permissions";
import { mediaUrl } from "@/lib/files";
import { getSiteUrl } from "@/lib/site";
import { Campaign } from "@/models/Campaign";
import { File as FileModel } from "@/models/File";
import { MARKETING_MENU } from "../../menu";

export const metadata: Metadata = { title: "Edit Marketing" };
export const dynamic = "force-dynamic";

export default async function EditCampaignPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePermission("Marketing", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  await connectDb();
  const doc = await Campaign.findOne({ _id: id, deleted_at: null }).lean();
  const attachment = doc?.whatsapp?.attachment ? await FileModel.findById(doc.whatsapp.attachment).select("path original_name kind").lean() : null;
  if (!doc) notFound();
  const [data, siteUrl, ready] = await Promise.all([campaignEditorData(), getSiteUrl(), aiReady()]);
  const initial: CampaignInput = {
    id,
    name: doc.name,
    channels: doc.channels as CampaignInput["channels"],
    trigger_forms: (doc.trigger_forms ?? []).map(String),
    trigger_inquiry: doc.trigger_inquiry,
    campaign_type: doc.campaign_type,
    target_date: doc.target_date,
    target_time: doc.target_time || "09:00",
    frequency: doc.frequency,
    repeat_days: doc.repeat_days,
    day_of_month: doc.day_of_month,
    start_date: doc.start_date,
    end_date: doc.end_date,
    start_time: doc.start_time || "09:00",
    audience_forms: (doc.audience_forms ?? []).map(String),
    audience_inquiries: doc.audience_inquiries,
    audience_list: doc.audience_list,
    email_subject: doc.email?.subject ?? "",
    email_body: doc.email?.body ?? "",
    sms_message: doc.sms?.message ?? "",
    whatsapp_message: doc.whatsapp?.message ?? "",
    whatsapp_attachment: attachment ? { id: String(attachment._id), url: mediaUrl(attachment.path), name: attachment.original_name, isImage: attachment.kind === "image" } : null,
  };
  return (
    <>
      <ModuleBar label="All Campaign Marketing" items={MARKETING_MENU} addHref="/admin/marketing/create" />
      <CampaignEditor
        aiReady={ready}
        key={String(doc.updated_at)}
        {...data}
        initial={initial}
        paused={doc.paused}
        nextRun={doc.next_run_at && !doc.paused ? formatDateTime(doc.next_run_at, data.timezone) : ""}
        licenseKey={getEnv().CKEDITOR_LICENSE_KEY}
        access={{ canUpload: can(admin.access, "File", "create"), canDelete: can(admin.access, "File", "delete"), siteUrl }}
      />
    </>
  );
}
