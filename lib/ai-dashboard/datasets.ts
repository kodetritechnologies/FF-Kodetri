import "server-only";
import type { Model } from "mongoose";
import type { ModuleKey } from "@/lib/permissions";
import { Blog } from "@/models/Blog";
import { CampaignRun } from "@/models/CampaignRun";
import { FormSubmission } from "@/models/FormSubmission";
import { INQUIRY_STATUSES, Inquiry } from "@/models/Inquiry";
import { LoginLog } from "@/models/LoginLog";
import { MailLog } from "@/models/MailLog";
import { Page } from "@/models/Page";
import { PageView } from "@/models/PageView";
import { SupportTicket, TICKET_PRIORITIES, TICKET_STATUSES } from "@/models/SupportTicket";

/**
 * What "Ask your dashboard" may read. The AI only names a dataset and fields from this list;
 * the query itself is built here, so it can never reach other collections or hidden fields
 * (password hashes, secrets, message bodies, IP addresses).
 */
export type FieldType = "string" | "number" | "boolean" | "date";

export interface DatasetField {
  name: string;
  label: string;
  type: FieldType;
  /** Known values, told to the AI so filters use the real spelling. */
  values?: string[];
  /** May appear in a table of rows (personal data is left out of groups and filters). */
  listOnly?: boolean;
}

export interface Dataset {
  key: string;
  label: string;
  description: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- any model
  model: Model<any>;
  /** The date that ranges and date groups use. */
  dateField: string;
  /** Always applied (trashed records are left out). */
  base: Record<string, unknown>;
  permission: ModuleKey;
  fields: DatasetField[];
  /** Fields counted with "count_distinct" (e.g. visitors). */
  distinct?: Array<{ name: string; label: string }>;
}

export const DATASETS: Dataset[] = [
  {
    key: "page_views",
    label: "Website page views",
    description: "One row per page a visitor opened on the website (bots and admins not counted).",
    model: PageView,
    dateField: "created_at",
    base: {},
    permission: "Analytics",
    distinct: [
      { name: "visitor", label: "Unique visitors" },
      { name: "session", label: "Visits (sessions)" },
    ],
    fields: [
      { name: "path", label: "Page address", type: "string" },
      { name: "title", label: "Page title", type: "string" },
      { name: "source", label: "Traffic source", type: "string", values: ["direct", "referral", "google_ads", "facebook_ads", "organic_google", "organic_bing", "social_facebook", "social_instagram", "social_linkedin", "social_twitter", "social_youtube"] },
      { name: "utm_campaign", label: "Campaign (utm_campaign)", type: "string" },
      { name: "country", label: "Country (2-letter code)", type: "string" },
      { name: "device", label: "Device", type: "string", values: ["desktop", "mobile", "tablet"] },
      { name: "browser", label: "Browser", type: "string" },
      { name: "os", label: "Operating system", type: "string" },
      { name: "duration", label: "Time on page (seconds)", type: "number" },
      { name: "entry", label: "First page of the visit", type: "boolean" },
    ],
  },
  {
    key: "inquiries",
    label: "Contact form inquiries",
    description: "Messages sent with the website's contact form (CMS → Inquiry).",
    model: Inquiry,
    dateField: "created_at",
    base: { deleted_at: null },
    permission: "Inquiry",
    fields: [
      { name: "inquiry_type", label: "Inquiry type", type: "string" },
      { name: "status", label: "Status", type: "string", values: [...INQUIRY_STATUSES] },
      { name: "name", label: "Name", type: "string", listOnly: true },
      { name: "email", label: "Email", type: "string", listOnly: true },
    ],
  },
  {
    key: "form_submissions",
    label: "Form submissions",
    description: "Answers sent with Form Builder forms.",
    model: FormSubmission,
    dateField: "created_at",
    base: {},
    permission: "FormSubmission",
    fields: [
      { name: "form_name", label: "Form", type: "string" },
      { name: "email", label: "Email", type: "string", listOnly: true },
    ],
  },
  {
    key: "support_tickets",
    label: "Support tickets",
    description: "Tickets in CMS → Support Ticket.",
    model: SupportTicket,
    dateField: "created_at",
    base: { deleted_at: null },
    permission: "SupportTicket",
    fields: [
      { name: "ticket_type", label: "Ticket type", type: "string" },
      { name: "priority", label: "Priority", type: "string", values: [...TICKET_PRIORITIES] },
      { name: "status", label: "Status", type: "string", values: [...TICKET_STATUSES] },
      { name: "ticket_number", label: "Ticket number", type: "number", listOnly: true },
      { name: "subject", label: "Subject", type: "string", listOnly: true },
      { name: "name", label: "Name", type: "string", listOnly: true },
    ],
  },
  {
    key: "blog_posts",
    label: "Blog posts",
    description: "Blog posts; published_at is empty for drafts.",
    model: Blog,
    dateField: "created_at",
    base: { deleted_at: null },
    permission: "Blog",
    fields: [
      { name: "name", label: "Title", type: "string", listOnly: true },
      { name: "featured", label: "Featured", type: "boolean" },
      { name: "published_at", label: "Published on", type: "date" },
    ],
  },
  {
    key: "pages",
    label: "Pages",
    description: "Website pages.",
    model: Page,
    dateField: "created_at",
    base: { deleted_at: null },
    permission: "Page",
    fields: [
      { name: "name", label: "Name", type: "string", listOnly: true },
      { name: "builder", label: "Made in the visual editor", type: "boolean" },
      { name: "is_homepage", label: "Homepage", type: "boolean" },
      { name: "updated_at", label: "Last changed", type: "date" },
    ],
  },
  {
    key: "emails",
    label: "Emails sent",
    description: "Every email the website tried to send (Mail Logs).",
    model: MailLog,
    dateField: "created_at",
    base: {},
    permission: "MailLog",
    fields: [
      { name: "status", label: "Status", type: "string", values: ["Sent", "Failed", "Skipped"] },
      { name: "source", label: "Sent by (module)", type: "string" },
      { name: "template", label: "Template", type: "string" },
      { name: "subject", label: "Subject", type: "string", listOnly: true },
    ],
  },
  {
    key: "admin_logins",
    label: "Admin sign-ins",
    description: "Sign-ins to the admin panel and failed attempts (Login Logs).",
    model: LoginLog,
    dateField: "created_at",
    base: {},
    permission: "LoginLog",
    fields: [
      { name: "success", label: "Signed in (true) or failed (false)", type: "boolean" },
      { name: "reason", label: "Method or reason", type: "string", values: ["", "email_code", "2fa", "2fa_backup_code", "bad_credentials", "inactive", "locked", "bad_code", "code_expired", "2fa_failed"] },
      { name: "email", label: "Email", type: "string", listOnly: true },
    ],
  },
  {
    key: "campaign_runs",
    label: "Marketing campaign sends",
    description: "Each time a marketing campaign was sent.",
    model: CampaignRun,
    dateField: "started_at",
    base: {},
    permission: "Marketing",
    fields: [
      { name: "status", label: "Status", type: "string", values: ["running", "completed", "failed"] },
      { name: "reason", label: "Why it ran", type: "string" },
      { name: "recipients", label: "Recipients", type: "number" },
      { name: "actor_name", label: "Started by", type: "string" },
    ],
  },
];

export const datasetByKey = (key: string) => DATASETS.find((dataset) => dataset.key === key) ?? null;
