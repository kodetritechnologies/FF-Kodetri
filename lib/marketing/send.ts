import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { getEnv } from "@/lib/config/env";
import { activeCredential } from "@/lib/credentials";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { sendMail } from "@/lib/mail";
import { normalizePhone, sendSms, sendWhatsapp, type WhatsappAttachment } from "@/lib/notifications/channels";
import { getSite, getSiteUrl } from "@/lib/site";
import { getWebsiteContext } from "@/lib/tenant/context";
import { Campaign } from "@/models/Campaign";
import { CampaignRun } from "@/models/CampaignRun";
import { File as FileModel } from "@/models/File";
import { FormSubmission } from "@/models/FormSubmission";
import { Inquiry } from "@/models/Inquiry";
import { Unsubscribe } from "@/models/Unsubscribe";
import { nextRunAt } from "./schedule";

const logger = createLogger("marketing");
const MAX_RECIPIENTS = 5000;
/** A run stuck longer than this (a crash) may be started again. */
const STALE_RUN_MS = 30 * 60 * 1000;

export interface Recipient {
  email: string;
  phone: string;
  name: string;
  /** Extra {{variables}}: the answers of the form that triggered the message. */
  vars: Record<string, string>;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const escapeHtml = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ── Unsubscribe links ─────────────────────────────────────────────────────

const sign = (address: string) => createHmac("sha256", getEnv().JWT_SECRET).update(`unsubscribe:${address.toLowerCase()}`).digest("base64url").slice(0, 32);

/** A link that unsubscribes this email address or phone number, without signing in. */
export function unsubscribeUrl(address: string): string {
  const base = (getWebsiteContext()?.url || getEnv().APP_URL).replace(/\/+$/, "");
  return `${base}/unsubscribe?a=${encodeURIComponent(Buffer.from(address.toLowerCase()).toString("base64url"))}&t=${sign(address)}`;
}

/** The address an unsubscribe link is for, when its signature is right. */
export function readUnsubscribe(a: string, t: string): string | null {
  let address: string;
  try {
    address = Buffer.from(String(a), "base64url").toString("utf8");
  } catch {
    return null;
  }
  const expected = Buffer.from(sign(address));
  const given = Buffer.from(String(t));
  return address && expected.length === given.length && timingSafeEqual(expected, given) ? address : null;
}

// ── Audience ──────────────────────────────────────────────────────────────

/** Finds a phone number among a form's answers (fields named phone, mobile, whatsapp...). */
function phoneFrom(values: Record<string, unknown>): string {
  for (const [key, value] of Object.entries(values))
    if (/phone|mobile|whatsapp|contact.?no|tel/i.test(key) && typeof value === "string") {
      const phone = normalizePhone(value);
      if (phone) return phone;
    }
  return "";
}

function nameFrom(values: Record<string, unknown>): string {
  for (const [key, value] of Object.entries(values)) if (/^(full.?)?name$|first.?name/i.test(key) && typeof value === "string") return value.slice(0, 100);
  return "";
}

/** Everyone a broadcast goes to, each email and phone once, unsubscribed people removed. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean Campaign
export async function campaignAudience(campaign: any): Promise<Recipient[]> {
  await connectDb();
  const people: Recipient[] = [];
  if (campaign.audience_forms?.length) {
    const rows = await FormSubmission.find({ form: { $in: campaign.audience_forms } }).select("email values").sort({ created_at: -1 }).limit(20000).lean();
    for (const row of rows) {
      const values = (row.values ?? {}) as Record<string, unknown>;
      people.push({ email: row.email || "", phone: phoneFrom(values), name: nameFrom(values), vars: {} });
    }
  }
  if (campaign.audience_inquiries) {
    const rows = await Inquiry.find({ deleted_at: null }).select("name email phone").sort({ created_at: -1 }).limit(20000).lean();
    for (const row of rows) people.push({ email: row.email || "", phone: normalizePhone(row.phone ?? "") ?? "", name: row.name ?? "", vars: {} });
  }
  for (const line of String(campaign.audience_list ?? "").split(/[\n,;]+/)) {
    const item = line.trim();
    if (EMAIL.test(item)) people.push({ email: item.toLowerCase(), phone: "", name: "", vars: {} });
    else if (normalizePhone(item)) people.push({ email: "", phone: normalizePhone(item)!, name: "", vars: {} });
  }
  // One entry per email address (or per phone when there is no email).
  const merged = new Map<string, Recipient>();
  for (const person of people) {
    const email = EMAIL.test(person.email) ? person.email.toLowerCase() : "";
    const key = email || person.phone;
    if (!key) continue;
    const known = merged.get(key);
    if (known) {
      known.phone ||= person.phone;
      known.name ||= person.name;
    } else merged.set(key, { ...person, email });
  }
  return [...merged.values()].slice(0, MAX_RECIPIENTS);
}

// ── Sending ───────────────────────────────────────────────────────────────

const fill = (template: string, vars: Record<string, string>, html: boolean) =>
  template.replace(/\{\{\s*([\w .-]+?)\s*\}\}/g, (match, key: string) => {
    const value = vars[key] ?? vars[key.toLowerCase()] ?? Object.entries(vars).find(([name]) => name.toLowerCase() === key.toLowerCase())?.[1];
    if (value === undefined) return "";
    return html && key !== "unsubscribe_url" ? escapeHtml(value) : value;
  });

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Sends a campaign's channels to the given people and records the run. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean Campaign
async function deliver(campaign: any, recipients: Recipient[], reason: "manual" | "schedule" | "trigger", actorName: string) {
  const run = await new CampaignRun({ campaign: campaign._id, reason, recipients: recipients.length, actor_name: actorName }).save();
  const totals = { email: { sent: 0, failed: 0, skipped: 0 }, sms: { sent: 0, failed: 0, skipped: 0 }, whatsapp: { sent: 0, failed: 0, skipped: 0 } };
  const errors: string[] = [];
  try {
    const [site, base] = await Promise.all([getSite(), getSiteUrl()]);
    const blocked = new Set(
      (
        await Unsubscribe.find({ address: { $in: recipients.flatMap((person) => [person.email, person.phone].filter(Boolean)) } })
          .select("address")
          .lean()
      ).map((row) => row.address),
    );
    const channels: string[] = campaign.channels ?? [];
    // WhatsApp downloads the attachment from the website; photos go as JPEG (it takes no WebP).
    let attachment: WhatsappAttachment | null = null;
    if (channels.includes("whatsapp") && campaign.whatsapp?.attachment) {
      const file = await FileModel.findById(campaign.whatsapp.attachment).select("path original_name kind mime").lean();
      if (file) {
        const photo = file.kind === "image" && file.mime !== "image/gif";
        attachment = { link: `${base}/media/${file.path}${photo ? "?w=1600&fm=jpeg" : ""}`, kind: photo ? "image" : "document", filename: file.original_name };
      } else errors.push("The WhatsApp attachment is no longer in the media library, so the messages were sent without it.");
    }
    // SMS and WhatsApp go out only when switched on under Credentials Setting.
    const ready = { sms: Boolean(await activeCredential("twilio").catch(() => null)), whatsapp: Boolean(await activeCredential("whatsapp").catch(() => null)) };
    for (const channel of ["sms", "whatsapp"] as const)
      if (channels.includes(channel) && !ready[channel]) errors.push(`${channel === "sms" ? "SMS (Twilio)" : "WhatsApp"} is off under Credentials Setting, so no ${channel === "sms" ? "SMS" : "WhatsApp"} messages were sent.`);
    for (const person of recipients) {
      const address = person.email || person.phone;
      const vars: Record<string, string> = {
        ...person.vars,
        name: person.name || person.vars.name || "",
        email: person.email,
        phone: person.phone,
        site_name: site?.name ?? "",
        site_url: base,
        unsubscribe_url: unsubscribeUrl(address),
      };
      if (channels.includes("email")) {
        if (!person.email) totals.email.skipped++;
        else if (blocked.has(person.email)) totals.email.skipped++;
        else {
          const body = fill(campaign.email?.body ?? "", vars, true);
          const footer = body.includes(vars.unsubscribe_url)
            ? ""
            : `<p style="margin-top:32px;font-size:12px;color:#6b7280">You get this email from ${escapeHtml(vars.site_name || base)}. <a href="${vars.unsubscribe_url}" style="color:#6b7280">Unsubscribe</a></p>`;
          const ok = await sendMail({ to: person.email, subject: fill(campaign.email?.subject ?? "", vars, false), text: "", html: body + footer, templateName: `Campaign: ${campaign.name}`, source: `Marketing: ${campaign.name}` });
          if (ok) totals.email.sent++;
          else {
            totals.email.failed++;
            errors.push(`Email to ${person.email} failed (see Mail Logs).`);
          }
        }
      }
      for (const channel of ["sms", "whatsapp"] as const) {
        if (!channels.includes(channel)) continue;
        if (!ready[channel] || !person.phone || blocked.has(person.phone)) {
          totals[channel].skipped++;
          continue;
        }
        try {
          const message = fill(campaign[channel]?.message ?? "", vars, false);
          await (channel === "sms" ? sendSms(person.phone, message) : sendWhatsapp(person.phone, message, "admin", attachment));
          totals[channel].sent++;
        } catch (error) {
          totals[channel].failed++;
          errors.push(`${channel === "sms" ? "SMS" : "WhatsApp"} to ${person.phone}: ${(error as Error).message}`.slice(0, 300));
        }
        // Providers limit how fast messages may go out.
        await wait(150);
      }
    }
    await CampaignRun.updateOne({ _id: run._id }, { $set: { ...totals, status: "completed", errors: errors.slice(0, 200), finished_at: new Date() } });
  } catch (error) {
    logger.error(`Campaign "${campaign.name}" failed`, error);
    await CampaignRun.updateOne({ _id: run._id }, { $set: { ...totals, status: "failed", errors: [...errors, (error as Error).message].slice(0, 200), finished_at: new Date() } });
  }
  return { runId: String(run._id), totals };
}

/**
 * Sends a campaign to its audience now. Claims the campaign first, so the same run never
 * goes out twice (for example from two servers). Returns null when a run is already going.
 */
export async function runCampaign(id: string, reason: "manual" | "schedule", actorName: string) {
  await connectDb();
  const now = new Date();
  const campaign = await Campaign.findOneAndUpdate(
    { _id: id, deleted_at: null, $or: [{ running_since: null }, { running_since: { $lt: new Date(now.getTime() - STALE_RUN_MS) } }] },
    { $set: { running_since: now } },
    { returnDocument: "after" },
  ).lean();
  if (!campaign) return null;
  try {
    const recipients = await campaignAudience(campaign);
    const result = await deliver(campaign, recipients, reason, actorName);
    const site = await getSite();
    // A one-time campaign is done once the scheduler sent it; a recurring one plans its next send.
    const next =
      reason !== "schedule" ? campaign.next_run_at : campaign.campaign_type === "interval" ? nextRunAt(campaign, new Date(), site?.timezone ?? "UTC") : null;
    await Campaign.updateOne({ _id: id }, { $set: { last_run_at: now, next_run_at: next, running_since: null } });
    return { ...result, recipients: recipients.length };
  } catch (error) {
    await Campaign.updateOne({ _id: id }, { $set: { running_since: null } });
    throw error;
  }
}

/** The scheduler's job: every campaign whose time has come. */
export async function runDueCampaigns(): Promise<number> {
  await connectDb();
  const due = await Campaign.find({ deleted_at: null, paused: false, next_run_at: { $ne: null, $lte: new Date() }, campaign_type: { $in: ["scheduled", "interval"] } })
    .select("_id")
    .limit(20)
    .lean();
  let ran = 0;
  for (const row of due) {
    try {
      if (await runCampaign(String(row._id), "schedule", "Scheduler")) ran++;
    } catch (error) {
      logger.error("Scheduled campaign failed", error);
    }
  }
  return ran;
}

/**
 * Event-Based Triggers: someone submitted a form (or the contact form). Every live campaign
 * with that trigger is sent to them. Never throws; call it from after().
 */
export async function triggerCampaigns(event: { kind: "form"; formId: string } | { kind: "inquiry" }, person: { email: string; phone: string; name: string; vars: Record<string, string> }) {
  try {
    await connectDb();
    const filter = event.kind === "form" ? { trigger_forms: event.formId } : { trigger_inquiry: true };
    const campaigns = await Campaign.find({ ...filter, deleted_at: null, paused: false }).lean();
    const recipient: Recipient = { email: EMAIL.test(person.email) ? person.email.toLowerCase() : "", phone: normalizePhone(person.phone) ?? phoneFrom(person.vars), name: person.name || nameFrom(person.vars), vars: person.vars };
    if (!recipient.email && !recipient.phone) return;
    for (const campaign of campaigns) await deliver(campaign, [recipient], "trigger", "Trigger");
  } catch (error) {
    logger.error("Campaign trigger failed", error);
  }
}
