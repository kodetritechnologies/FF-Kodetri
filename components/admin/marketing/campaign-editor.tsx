"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import Swal from "sweetalert2";
import { saveCampaignAction, sendCampaignNowAction, setCampaignPausedAction } from "@/app/admin/(panel)/marketing/actions";
import { AiGenerateButton } from "@/components/admin/ai-generate";
import { CkField } from "@/components/admin/ck-field";
import { generateCampaignAction } from "@/lib/ai-generate";
import { FilePickerModal, ImageField } from "@/components/admin/image-field";
import { CONFIRM_COLOUR, confirmDialog, toast } from "@/lib/confirm";
import { CAMPAIGN_TYPES, CHANNELS, DAYS, MINUTES, SMS_LIMIT, VARIABLES, type CampaignChannel, type CampaignInput } from "@/lib/marketing/types";

const HOURS = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"));

/** WhatsApp formatting (*bold*, _italic_, ~strike~, `mono`, ```code```) as HTML for the preview. */
function whatsappHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/```([\s\S]+?)```/g, "<pre class=\"mb-0\">$1</pre>")
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*([^*\n]+)\*/g, "<strong>$1</strong>")
    .replace(/_([^_\n]+)_/g, "<em>$1</em>")
    .replace(/~([^~\n]+)~/g, "<del>$1</del>")
    .replace(/^&gt; (.*)$/gm, "<span class=\"mk-wa-quote\">$1</span>")
    .replace(/\n/g, "<br>");
}

function TimePicker({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const [hour = "09", minute = "00"] = value ? value.split(":") : [];
  return (
    <div className="d-flex gap-1 align-items-center" role="group" aria-label={label}>
      <select className="form-select" aria-label={`${label} hour`} value={hour} onChange={(event) => onChange(`${event.target.value}:${minute}`)}>
        {HOURS.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
      <span>:</span>
      <select className="form-select" aria-label={`${label} minutes`} value={minute} onChange={(event) => onChange(`${hour}:${event.target.value}`)}>
        {MINUTES.map((item) => (
          <option key={item}>{item}</option>
        ))}
      </select>
    </div>
  );
}

export function CampaignEditor({
  initial,
  forms,
  inquiryCount,
  ready,
  timezone,
  licenseKey,
  access,
  paused,
  nextRun,
  aiReady = false,
}: {
  initial: CampaignInput;
  /** Forms with how many submissions they hold. */
  forms: Array<{ id: string; name: string; count: number }>;
  inquiryCount: number;
  /** Which channels are switched on under Credentials Setting. */
  ready: Record<CampaignChannel, boolean>;
  timezone: string;
  licenseKey: string;
  access: { canUpload: boolean; canDelete: boolean; siteUrl: string };
  paused: boolean;
  /** Already formatted. */
  nextRun: string;
  /** AI is set up under Credentials Setting. */
  aiReady?: boolean;
}) {
  const router = useRouter();
  const [data, setData] = useState<CampaignInput>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<CampaignChannel>(initial.channels[0] ?? "email");
  const [picker, setPicker] = useState<{ resolve: (url: string | null) => void } | null>(null);
  const whatsappBox = useRef<HTMLTextAreaElement>(null);
  const isEdit = Boolean(initial.id);
  const set = (patch: Partial<CampaignInput>) => setData((current) => ({ ...current, ...patch }));
  // A new key re-creates the email editor with the text the AI wrote.
  const [editorKey, setEditorKey] = useState(0);

  async function generate(prompt: string): Promise<string | null> {
    if (data.channels.length === 0) return "Please select at least one communication channel!";
    const result = await generateCampaignAction(prompt, data.channels, data.name);
    if (!result.ok) return result.message;
    set({
      ...(result.data.name && !data.name.trim() ? { name: result.data.name } : {}),
      ...(result.data.email ? { email_subject: result.data.email.subject, email_body: result.data.email.body } : {}),
      ...(result.data.sms !== undefined ? { sms_message: result.data.sms } : {}),
      ...(result.data.whatsapp !== undefined ? { whatsapp_message: result.data.whatsapp } : {}),
    });
    if (result.data.email) setEditorKey((value) => value + 1);
    toast("success", "Content generated. Check it before you save.");
    return null;
  }
  const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

  /** Wraps the selected WhatsApp text in a formatting mark, or starts the line with one. */
  function format(open: string, close = open, linePrefix = false) {
    const box = whatsappBox.current;
    if (!box) return;
    const { selectionStart: start, selectionEnd: end, value } = box;
    const next = linePrefix ? `${value.slice(0, start)}${open}${value.slice(start)}` : `${value.slice(0, start)}${open}${value.slice(start, end) || "text"}${close}${value.slice(end)}`;
    set({ whatsapp_message: next });
    requestAnimationFrame(() => box.focus());
  }

  async function submit() {
    setSaving(true);
    let result: Awaited<ReturnType<typeof saveCampaignAction>>;
    try {
      result = await saveCampaignAction(data);
    } catch {
      result = { ok: false, message: "Something went wrong. Please try again." };
    }
    setSaving(false);
    setErrors(result.errors ?? {});
    if (!result.ok) {
      await Swal.fire({ icon: "warning", title: "Please check the campaign", html: result.message.split("\n").map((line) => `<div>${line.replace(/</g, "&lt;")}</div>`).join(""), confirmButtonColor: CONFIRM_COLOUR });
      return;
    }
    toast("success", result.message);
    if (!isEdit && result.id) router.push(`/admin/marketing/${result.id}/edit`);
    router.refresh();
  }

  async function sendNow() {
    if (!(await confirmDialog({ title: "Send Immediately?", text: "Are you sure you want to send this campaign to its audience now?", confirmText: "Yes, send it" }))) return;
    const result = await sendCampaignNowAction(initial.id);
    toast(result.ok ? "success" : "error", result.message);
  }

  async function pause() {
    const result = await setCampaignPausedAction(initial.id, !paused);
    toast(result.ok ? "success" : "error", result.message);
    router.refresh();
  }

  const channelOn = (channel: CampaignChannel) => data.channels.includes(channel);
  const previewTabs = CHANNELS.filter((item) => channelOn(item.value));
  const active = previewTabs.some((item) => item.value === tab) ? tab : previewTabs[0]?.value;
  const invalid = (key: string) => (errors[key] ? " is-invalid" : "");
  const audienceCount = forms.filter((form) => data.audience_forms.includes(form.id)).reduce((sum, form) => sum + form.count, 0) + (data.audience_inquiries ? inquiryCount : 0) + data.audience_list.split(/[\n,;]+/).filter((line) => line.trim()).length;

  return (
    <div className="row g-3">
      <div className="col-lg-6">
        <div className="card mb-3">
          <div className="card-body">
            <label className="form-label fw-semibold" htmlFor="campaignName">
              Campaign Name<span className="text-danger"> *</span>
            </label>
            <input id="campaignName" className={`form-control${invalid("name")}`} placeholder="Enter campaign name" value={data.name} maxLength={150} onChange={(event) => set({ name: event.target.value })} />
            {errors.name ? <div className="invalid-feedback">{errors.name}</div> : null}

            <div className="mt-4">
              <div className="form-label fw-semibold">Event-Based Triggers (Optional)</div>
              <div className={`border rounded p-2${errors.trigger ? " border-danger" : ""}`}>
                <label className="form-check-label d-block mb-1">
                  <input type="checkbox" className="form-check-input me-2" checked={data.trigger_inquiry} onChange={(event) => set({ trigger_inquiry: event.target.checked })} />
                  ✅ On Contact Form (Inquiry)
                </label>
                <div className="small text-body-secondary mb-1">✅ On Form Submission:</div>
                {forms.length === 0 ? <div className="small text-body-secondary ms-4">No forms yet (Builders → Form Builder).</div> : null}
                {forms.map((form) => (
                  <label key={form.id} className="form-check-label d-block ms-4">
                    <input type="checkbox" className="form-check-input me-2" checked={data.trigger_forms.includes(form.id)} onChange={() => set({ trigger_forms: toggle(data.trigger_forms, form.id) })} />
                    {form.name}
                  </label>
                ))}
              </div>
              <div className={errors.trigger ? "invalid-feedback d-block" : "form-text"}>{errors.trigger || "💡 Events will trigger automatically when users perform these actions on your website: the campaign goes to that visitor."}</div>
            </div>

            <h2 className="h6 fw-semibold mt-4">
              <i className="bi bi-clock me-1" aria-hidden="true" /> Delivery Schedule
            </h2>
            <div className="row g-2">
              {CAMPAIGN_TYPES.map((type) => (
                <div key={type.value} className="col-6 col-xl-3">
                  <button type="button" className={`mk-type w-100 ${data.campaign_type === type.value ? "is-active" : ""}`} aria-pressed={data.campaign_type === type.value} onClick={() => set({ campaign_type: type.value })}>
                    <i className={`bi bi-${type.icon} fs-4`} aria-hidden="true" />
                    <span className="fw-semibold">{type.label}</span>
                  </button>
                </div>
              ))}
            </div>
            <div className="form-text">{CAMPAIGN_TYPES.find((type) => type.value === data.campaign_type)?.hint}</div>

            {data.campaign_type === "scheduled" ? (
              <div className="row g-2 mt-1">
                <div className="col-sm-6">
                  <label className="form-label small" htmlFor="mk-target-date">
                    Target Date
                  </label>
                  <input id="mk-target-date" type="date" className={`form-control${invalid("schedule")}`} value={data.target_date} onChange={(event) => set({ target_date: event.target.value })} />
                </div>
                <div className="col-sm-6">
                  <span className="form-label small d-block">Target Time</span>
                  <TimePicker label="Target Time" value={data.target_time} onChange={(value) => set({ target_time: value })} />
                </div>
              </div>
            ) : null}
            {data.campaign_type === "interval" ? (
              <div className="mt-2">
                <div className="btn-group btn-group-sm mb-2" role="group" aria-label="Frequency">
                  {(["daily", "weekly", "monthly"] as const).map((frequency) => (
                    <button key={frequency} type="button" className={`btn text-uppercase ${data.frequency === frequency ? "btn-warning" : "btn-outline-secondary"}`} onClick={() => set({ frequency })}>
                      {frequency}
                    </button>
                  ))}
                </div>
                {data.frequency === "weekly" ? (
                  <div className="mb-2">
                    <div className="form-label small">Repeat On</div>
                    <div className="d-flex gap-1">
                      {DAYS.map((day, index) => (
                        <button key={index} type="button" className={`mk-day ${data.repeat_days.includes(index) ? "is-active" : ""}`} aria-pressed={data.repeat_days.includes(index)} aria-label={["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][index]} onClick={() => set({ repeat_days: toggle(data.repeat_days, index) })}>
                          {day}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
                {data.frequency === "monthly" ? (
                  <div className="mb-2" style={{ maxWidth: 160 }}>
                    <label className="form-label small" htmlFor="mk-dom">
                      Day of Month
                    </label>
                    <select id="mk-dom" className="form-select" value={data.day_of_month} onChange={(event) => set({ day_of_month: Number(event.target.value) })}>
                      {Array.from({ length: 31 }, (_, day) => (
                        <option key={day + 1} value={day + 1}>
                          {day + 1}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}
                <div className="row g-2">
                  <div className="col-sm-4">
                    <label className="form-label small" htmlFor="mk-start">
                      Start Date
                    </label>
                    <input id="mk-start" type="date" className={`form-control${invalid("schedule")}`} value={data.start_date} onChange={(event) => set({ start_date: event.target.value })} />
                  </div>
                  <div className="col-sm-4">
                    <label className="form-label small" htmlFor="mk-end">
                      End Date (Optional)
                    </label>
                    <input id="mk-end" type="date" className="form-control" value={data.end_date} onChange={(event) => set({ end_date: event.target.value })} />
                  </div>
                  <div className="col-sm-4">
                    <span className="form-label small d-block">Start Time</span>
                    <TimePicker label="Start Time" value={data.start_time} onChange={(value) => set({ start_time: value })} />
                  </div>
                </div>
              </div>
            ) : null}
            {data.campaign_type === "scheduled" || data.campaign_type === "interval" ? (
              <div className="small text-body-secondary mt-2">
                <i className="bi bi-globe me-1" aria-hidden="true" /> Sending in timezone: {timezone}
                {nextRun ? <> · Next send: {nextRun}</> : null}
              </div>
            ) : null}
            {errors.schedule ? <div className="invalid-feedback d-block">{errors.schedule}</div> : null}

            {data.campaign_type !== "event" ? (
              <div className="mt-4">
                <div className="form-label fw-semibold">
                  Send To<span className="text-danger"> *</span>
                </div>
                <div className={`border rounded p-2${errors.audience ? " border-danger" : ""}`}>
                  {forms.map((form) => (
                    <label key={form.id} className="form-check-label d-block">
                      <input type="checkbox" className="form-check-input me-2" checked={data.audience_forms.includes(form.id)} onChange={() => set({ audience_forms: toggle(data.audience_forms, form.id) })} />
                      People who submitted “{form.name}” <span className="text-body-secondary">({form.count})</span>
                    </label>
                  ))}
                  <label className="form-check-label d-block">
                    <input type="checkbox" className="form-check-input me-2" checked={data.audience_inquiries} onChange={(event) => set({ audience_inquiries: event.target.checked })} />
                    Contact form senders (Inquiry) <span className="text-body-secondary">({inquiryCount})</span>
                  </label>
                  <label className="form-label small mt-2 mb-1" htmlFor="mk-list">
                    More email addresses or phone numbers (with country code), one per line
                  </label>
                  <textarea id="mk-list" className="form-control" rows={3} value={data.audience_list} placeholder={"someone@example.com\n+919876543210"} onChange={(event) => set({ audience_list: event.target.value })} />
                </div>
                <div className={errors.audience ? "invalid-feedback d-block" : "form-text"}>
                  {errors.audience || `About ${audienceCount} recipient(s) before duplicates and unsubscribed people are removed.`}
                </div>
              </div>
            ) : null}

            <div className="form-label fw-semibold mt-4">
              Select Communication Channels<span className="text-danger"> *</span>
            </div>
            <div className="row g-2">
              {CHANNELS.map((channel) => (
                <div key={channel.value} className="col-4">
                  <label className={`mk-channel ${channelOn(channel.value) ? "is-active" : ""}`}>
                    <input type="checkbox" className="form-check-input" checked={channelOn(channel.value)} onChange={() => set({ channels: toggle(data.channels, channel.value) })} />
                    <i className={`bi bi-${channel.icon} fs-4`} aria-hidden="true" />
                    <span className="fw-semibold">{channel.label}</span>
                    {!ready[channel.value] ? <span className="small text-danger">Off in Credentials</span> : null}
                  </label>
                </div>
              ))}
            </div>
            {errors.channels ? <div className="invalid-feedback d-block">{errors.channels}</div> : null}
            {data.channels.some((channel) => !ready[channel]) ? (
              <div className="alert alert-warning small mt-2 mb-0">
                Some chosen channels are not set up yet. Switch them on under the gear icon → <Link href="/admin/setting/credentials">Credentials Setting</Link>, otherwise they are skipped when sending.
              </div>
            ) : null}
          </div>
        </div>

        <div className="d-flex justify-content-end mb-3">
          <AiGenerateButton
            ready={aiReady}
            className="btn btn-outline-primary"
            placeholder="E.g., Write a catchy email about a 10% off flash sale on all shoes."
            generate={generate}
          />
        </div>

        {channelOn("email") ? (
          <div className="card mb-3">
            <div className="card-header bg-white fw-semibold">📧 Email Content</div>
            <div className="card-body">
              <label className="form-label" htmlFor="mk-subject">
                Subject Line<span className="text-danger"> *</span>
              </label>
              <input id="mk-subject" className={`form-control${invalid("email_subject")}`} value={data.email_subject} maxLength={200} onChange={(event) => set({ email_subject: event.target.value })} />
              {errors.email_subject ? <div className="invalid-feedback">{errors.email_subject}</div> : null}
              <div className="form-label mt-3">
                Message Body<span className="text-danger"> *</span>
              </div>
              <CkField key={editorKey} name="email_body" defaultValue={data.email_body} licenseKey={licenseKey} invalid={Boolean(errors.email_body)} ariaLabel="Message Body" onChange={(html) => set({ email_body: html })} pickImage={() => new Promise((resolve) => setPicker({ resolve }))} />
              {errors.email_body ? <div className="invalid-feedback d-block">{errors.email_body}</div> : null}
              <div className="form-text">An unsubscribe link is added at the bottom unless the message uses {"{{unsubscribe_url}}"} itself.</div>
            </div>
          </div>
        ) : null}

        {channelOn("sms") ? (
          <div className="card mb-3">
            <div className="card-header bg-white fw-semibold">📱 SMS Content</div>
            <div className="card-body">
              <label className="form-label" htmlFor="mk-sms">
                SMS Message<span className="text-danger"> *</span>
              </label>
              <textarea id="mk-sms" className={`form-control${invalid("sms_message")}`} rows={3} placeholder={`Enter your SMS message (max ${SMS_LIMIT} characters)`} value={data.sms_message} onChange={(event) => set({ sms_message: event.target.value })} />
              <div className={`small text-end ${data.sms_message.length >= SMS_LIMIT ? "text-danger fw-semibold" : "text-body-secondary"}`}>
                {data.sms_message.length} / {SMS_LIMIT}
              </div>
              {errors.sms_message ? <div className="invalid-feedback d-block">{errors.sms_message}</div> : null}
            </div>
          </div>
        ) : null}

        {channelOn("whatsapp") ? (
          <div className="card mb-3">
            <div className="card-header bg-white fw-semibold">💬 WhatsApp Content</div>
            <div className="card-body">
              <div className="btn-toolbar gap-1 mb-2" role="toolbar" aria-label="WhatsApp formatting">
                {(
                  [
                    ["B", "*", "*", false, "Bold"],
                    ["I", "_", "_", false, "Italic"],
                    ["S", "~", "~", false, "Strikethrough"],
                    ["Mono", "`", "`", false, "Monospace"],
                    ["``` Code", "```", "```", false, "Code block"],
                    ["• UL", "- ", "", true, "Bulleted list"],
                    ["1. OL", "1. ", "", true, "Numbered list"],
                    ["> Quote", "> ", "", true, "Quote"],
                  ] as const
                ).map(([label, open, close, prefix, title]) => (
                  <button key={label} type="button" className="btn btn-sm btn-outline-secondary" title={title} onClick={() => format(open, close, prefix)}>
                    {label}
                  </button>
                ))}
              </div>
              <textarea ref={whatsappBox} className={`form-control${invalid("whatsapp_message")}`} rows={5} aria-label="WhatsApp message" placeholder="Type WhatsApp message with formatting..." value={data.whatsapp_message} onChange={(event) => set({ whatsapp_message: event.target.value })} />
              {errors.whatsapp_message ? <div className="invalid-feedback d-block">{errors.whatsapp_message}</div> : null}
              <div className="mt-3" data-testid="whatsapp-attachment">
                <div className="form-label mb-1">Attachment (Optional)</div>
                <ImageField
                  name="whatsapp_attachment_id"
                  imagesOnly={false}
                  access={access}
                  buttonLabel="Choose photo or file"
                  initial={data.whatsapp_attachment ? [data.whatsapp_attachment] : []}
                  onChange={(files) => set({ whatsapp_attachment: files[0] ? { id: files[0].id, url: files[0].url, name: files[0].name ?? "file", isImage: files[0].isImage === true } : null })}
                />
                {errors.whatsapp_attachment ? <div className="invalid-feedback d-block">{errors.whatsapp_attachment}</div> : null}
                <div className="form-text">A photo (sent as JPEG) or a PDF / Office / text file, sent with the message. WhatsApp downloads it from this website, so the site must be reachable on the internet.</div>
              </div>
              <div className="form-text">WhatsApp only delivers free text to people who wrote to your number in the last 24 hours; others need an approved template in Meta.</div>
            </div>
          </div>
        ) : null}

        <div className="small text-body-secondary mb-3">
          Variables: {VARIABLES.map((item) => <code key={item} className="me-2">{item}</code>)} and, for triggered messages, every form field by its name.
        </div>

        <div className="d-flex flex-wrap gap-2 mb-4">
          <button type="button" className="btn btn-primary" disabled={saving} onClick={submit}>
            {saving ? <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" /> : null}
            {isEdit ? "Update Campaign" : "🚀 Create Campaign"}
          </button>
          {isEdit && data.campaign_type !== "event" ? (
            <button type="button" className="btn btn-danger text-white" onClick={sendNow}>
              <i className="bi bi-lightning-charge me-1" aria-hidden="true" /> Send Immediately
            </button>
          ) : null}
          {isEdit && data.campaign_type !== "immediate" ? (
            <button type="button" className="btn btn-warning" onClick={pause}>
              <i className={`bi bi-${paused ? "play" : "pause"}-fill me-1`} aria-hidden="true" /> {paused ? "Resume" : "Pause"}
            </button>
          ) : null}
          {isEdit ? (
            <Link href={`/admin/marketing/${initial.id}/runs`} className="btn btn-outline-primary">
              <i className="bi bi-clock-history me-1" aria-hidden="true" /> Sent History
            </Link>
          ) : null}
        </div>
      </div>

      <div className="col-lg-6">
        <div className="card position-sticky" style={{ top: 72 }}>
          <div className="card-header bg-white">
            <div className="btn-group btn-group-sm" role="tablist" aria-label="Preview">
              {previewTabs.map((item) => (
                <button key={item.value} type="button" role="tab" aria-selected={active === item.value} className={`btn ${active === item.value ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setTab(item.value)}>
                  {item.value === "email" ? "📧 Email" : item.value === "whatsapp" ? "💬 WhatsApp" : "📱 SMS"}
                </button>
              ))}
            </div>
          </div>
          <div className="card-body mk-preview">
            {!active ? <div className="text-body-secondary text-center py-5">No preview available</div> : null}
            {active === "email" ? (
              <div className="border rounded bg-white">
                <div className="border-bottom p-2 small">
                  <strong>Subject:</strong> {data.email_subject || <span className="text-body-secondary">(no subject)</span>}
                </div>
                {/* The editor's HTML is cleaned again on the server when saved. */}
                <div className="p-3 site-prose" dangerouslySetInnerHTML={{ __html: data.email_body || "<p class='text-body-secondary'>Compose your marketing message...</p>" }} />
                <div className="px-3 pb-3 small text-body-secondary">You get this email from your website. Unsubscribe</div>
              </div>
            ) : null}
            {active === "whatsapp" ? (
              <div className="mk-wa">
                <div className="mk-wa-head">WhatsApp Content</div>
                <div className="mk-wa-bubble">
                  {data.whatsapp_attachment ? (
                    data.whatsapp_attachment.isImage ? (
                      // eslint-disable-next-line @next/next/no-img-element -- media library file
                      <img src={data.whatsapp_attachment.url} alt="" className="d-block rounded mb-1" style={{ maxWidth: "100%", maxHeight: 180 }} />
                    ) : (
                      <div className="border rounded p-2 mb-1 small bg-white" data-testid="wa-preview-file">
                        <i className="bi bi-file-earmark me-1" aria-hidden="true" />
                        {data.whatsapp_attachment.name}
                      </div>
                    )
                  ) : null}
                  <span dangerouslySetInnerHTML={{ __html: whatsappHtml(data.whatsapp_message || "Type WhatsApp message with formatting...") }} />
                  <span className="mk-time">now</span>
                </div>
              </div>
            ) : null}
            {active === "sms" ? (
              <div className="mk-sms">
                <div className="small text-body-secondary text-center mb-2">📱 SMS Preview</div>
                <div className="mk-sms-bubble">{data.sms_message || "Enter your SMS message"}</div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
      {picker ? (
        <FilePickerModal
          multiple={false}
          imagesOnly
          access={access}
          onPick={(picked) => {
            picker.resolve(picked[0]?.url ? new URL(picked[0].url, access.siteUrl).href : null);
            setPicker(null);
          }}
          onClose={() => {
            picker.resolve(null);
            setPicker(null);
          }}
        />
      ) : null}
    </div>
  );
}
