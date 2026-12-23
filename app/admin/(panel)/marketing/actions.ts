"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { toSlug, uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { dayIn } from "@/lib/analytics/stats";
import { nextRunAt, zonedTime } from "@/lib/marketing/schedule";
import { enqueue } from "@/lib/jobs/queue";
import { CHANNELS, MINUTES, SMS_LIMIT, type CampaignInput } from "@/lib/marketing/types";
import { plainText, richText } from "@/lib/security/sanitize";
import { getSite } from "@/lib/site";
import { Campaign } from "@/models/Campaign";
import { Form } from "@/models/Form";
import { File as FileModel } from "@/models/File";

const WHATSAPP_DOCUMENTS = ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "text/plain"];

type Result = { ok: boolean; message: string; id?: string; errors?: Record<string, string> };

const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):(\d{2})$/;
const tenMinutes = (time: string) => MINUTES.includes(time.slice(3, 5));

/** Creates or updates a campaign. A new "Send Now" campaign goes out right after saving. */
export async function saveCampaignAction(input: CampaignInput): Promise<Result> {
  const id = String(input?.id ?? "");
  const actor = await authorize("Marketing", id ? "update" : "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  const errors: Record<string, string> = {};
  const name = plainText(String(input.name ?? "")).slice(0, 150);
  if (!name) errors.name = "Campaign Name is required";
  const channels = [...new Set((input.channels ?? []).filter((channel) => CHANNELS.some((item) => item.value === channel)))];
  if (channels.length === 0) errors.channels = "Please select at least one communication channel!";
  const type = ["immediate", "scheduled", "interval", "event"].includes(input.campaign_type) ? input.campaign_type : "immediate";

  await connectDb();
  const formIds = async (list: string[]) => {
    const ids = [...new Set((list ?? []).map(String).filter(isId))];
    return ids.length ? (await Form.find({ _id: { $in: ids }, deleted_at: null }).select("_id").lean()).map((row) => String(row._id)) : [];
  };
  const triggerForms = await formIds(input.trigger_forms);
  const audienceForms = await formIds(input.audience_forms);
  const audienceList = String(input.audience_list ?? "").slice(0, 100_000);
  if (type === "event" && triggerForms.length === 0 && !input.trigger_inquiry) errors.trigger = "Please select a form (or the contact form) for Event Only campaigns!";
  if (type !== "event" && audienceForms.length === 0 && !input.audience_inquiries && !audienceList.trim()) errors.audience = "Please choose who gets this campaign!";

  const site = await getSite();
  const timezone = site?.timezone ?? "UTC";
  const now = new Date();
  const schedule = {
    campaign_type: type,
    target_date: DAY.test(input.target_date) ? input.target_date : "",
    target_time: TIME.test(input.target_time) ? input.target_time : "",
    frequency: ["daily", "weekly", "monthly"].includes(input.frequency) ? input.frequency : "daily",
    repeat_days: [...new Set((input.repeat_days ?? []).map(Number).filter((day) => day >= 0 && day <= 6))].sort(),
    day_of_month: Math.min(31, Math.max(1, Math.round(Number(input.day_of_month)) || 1)),
    start_date: DAY.test(input.start_date) ? input.start_date : "",
    end_date: DAY.test(input.end_date) ? input.end_date : "",
    start_time: TIME.test(input.start_time) ? input.start_time : "",
  };
  if (type === "scheduled") {
    if (!schedule.target_date || !schedule.target_time) errors.schedule = "Please select a target date and time!";
    else if (!tenMinutes(schedule.target_time)) errors.schedule = "Target time must be in 10-minute increments!";
    else if (zonedTime(schedule.target_date, schedule.target_time, timezone) <= now) errors.schedule = "Please select only future dates and times!";
  }
  if (type === "interval") {
    if (!schedule.start_date || !schedule.start_time) errors.schedule = "Please select a start date and time for the recurring campaign!";
    else if (!tenMinutes(schedule.start_time)) errors.schedule = "Start time must be in 10-minute increments!";
    else if (schedule.end_date && schedule.end_date < schedule.start_date) errors.schedule = "The End Date must be after the Start Date!";
    else if (schedule.frequency === "weekly" && schedule.repeat_days.length === 0) errors.schedule = "Please pick at least one day to repeat on!";
    else if (schedule.end_date && schedule.end_date < dayIn(now, timezone)) errors.schedule = "Please select only future dates and times!";
  }

  const subject = plainText(String(input.email_subject ?? "")).slice(0, 200);
  const body = richText(String(input.email_body ?? "").slice(0, 300_000));
  const sms = plainText(String(input.sms_message ?? ""));
  const whatsapp = plainText(String(input.whatsapp_message ?? "")).slice(0, 4000);
  if (channels.includes("email")) {
    if (!subject) errors.email_subject = "Please fill in Email subject!";
    if (!plainText(body) && !/<img/i.test(body)) errors.email_body = "Please fill in Email body!";
  }
  if (channels.includes("sms")) {
    if (!sms) errors.sms_message = "Please fill in SMS message!";
    else if (sms.length > SMS_LIMIT) errors.sms_message = `The SMS message can have up to ${SMS_LIMIT} characters.`;
  }
  if (channels.includes("whatsapp") && !whatsapp) errors.whatsapp_message = "Please fill in WhatsApp message!";
  const attachmentId = String(input.whatsapp_attachment?.id ?? "");
  const attachment = attachmentId && isId(attachmentId) ? await FileModel.findById(attachmentId).select("mime kind").lean() : null;
  if (attachmentId && !attachment) errors.whatsapp_attachment = "The attachment is no longer in the media library.";
  else if (attachment && attachment.kind !== "image" && !WHATSAPP_DOCUMENTS.includes(attachment.mime)) errors.whatsapp_attachment = "WhatsApp can send photos, PDF, Word, Excel, PowerPoint and text files.";
  if (Object.keys(errors).length) return { ok: false, message: Object.values(errors).join("\n"), errors };

  if (id && !isId(id)) return { ok: false, message: "Campaign not found" };
  const existing = id ? await Campaign.findOne({ _id: id, deleted_at: null }) : null;
  if (id && !existing) return { ok: false, message: "Campaign not found" };
  const next = type === "scheduled" || type === "interval" ? nextRunAt(schedule, now, timezone) : null;
  if (type === "interval" && !next) return { ok: false, message: "This recurring campaign has no future date to run on. Check its dates.", errors: { schedule: "No future run." } };

  const doc = existing ?? new Campaign({ slug: await uniqueSlug(Campaign, toSlug(name) || "campaign") });
  doc.set({
    name,
    channels,
    trigger_forms: triggerForms,
    trigger_inquiry: input.trigger_inquiry === true,
    ...schedule,
    audience_forms: audienceForms,
    audience_inquiries: input.audience_inquiries === true,
    audience_list: audienceList,
    email: { subject, body },
    sms: { message: sms },
    whatsapp: { message: whatsapp, attachment: attachment ? attachment._id : null },
    next_run_at: next,
  });
  await doc.save();
  await logActivity({ module: "Marketing", action: existing ? "updated" : "created", actorId: actor.id, actorName: actor.name, targetId: String(doc._id), summary: `${existing ? "Updated" : "Created"} campaign "${name}"` });
  const sendNow = !existing && type === "immediate";
  if (sendNow) await enqueue("campaign.run", { id: String(doc._id), actor: actor.name }, { label: `Campaign "${name}"`, maxAttempts: 1 });
  revalidatePath("/admin/marketing", "layout");
  return {
    ok: true,
    message: existing ? "Campaign updated successfully!" : `Marketing "${name}" created successfully!${sendNow ? " Sending has started." : ""}`,
    id: String(doc._id),
  };
}

/** "Send Immediately": sends the campaign to its audience now, whatever its schedule. */
export async function sendCampaignNowAction(id: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Marketing", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(String(id))) return { ok: false, message: "Campaign not found" };
  await connectDb();
  const campaign = await Campaign.findOne({ _id: id, deleted_at: null }).lean();
  if (!campaign) return { ok: false, message: "Campaign not found" };
  if (campaign.running_since) return { ok: false, message: "This campaign is being sent right now. Try again when it has finished." };
  await enqueue("campaign.run", { id, actor: actor.name }, { label: `Campaign "${campaign.name}"`, maxAttempts: 1 });
  await logActivity({ module: "Marketing", action: "sent", actorId: actor.id, actorName: actor.name, targetId: id, summary: `Sent campaign "${campaign.name}" now` });
  return { ok: true, message: "Sending has started. The result appears under Sent History." };
}

/** Pauses or resumes a scheduled, recurring or triggered campaign. */
export async function setCampaignPausedAction(id: string, paused: boolean): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("Marketing", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(String(id))) return { ok: false, message: "Campaign not found" };
  await connectDb();
  const campaign = await Campaign.findOne({ _id: id, deleted_at: null });
  if (!campaign) return { ok: false, message: "Campaign not found" };
  campaign.paused = paused === true;
  // Resuming a recurring campaign plans its next run from now (missed runs are not sent).
  if (!campaign.paused && (campaign.campaign_type === "interval" || campaign.campaign_type === "scheduled"))
    campaign.next_run_at = nextRunAt(campaign.toObject(), new Date(), (await getSite())?.timezone ?? "UTC");
  await campaign.save();
  await logActivity({ module: "Marketing", action: paused ? "paused" : "resumed", actorId: actor.id, actorName: actor.name, targetId: id, summary: `${paused ? "Paused" : "Resumed"} campaign "${campaign.name}"` });
  revalidatePath("/admin/marketing", "layout");
  return { ok: true, message: paused ? "Campaign paused" : "Campaign resumed" };
}
