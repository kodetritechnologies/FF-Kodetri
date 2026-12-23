/** Campaign Marketing data shared by the editor (browser) and the server. */
export type CampaignChannel = "email" | "sms" | "whatsapp";
export type CampaignType = "immediate" | "scheduled" | "interval" | "event";
export type Frequency = "daily" | "weekly" | "monthly";

export interface CampaignInput {
  id: string;
  name: string;
  channels: CampaignChannel[];
  /** Event-Based Triggers: send to the visitor when they submit one of these forms, or the contact form. */
  trigger_forms: string[];
  trigger_inquiry: boolean;
  campaign_type: CampaignType;
  target_date: string;
  target_time: string;
  frequency: Frequency;
  repeat_days: number[];
  day_of_month: number;
  start_date: string;
  end_date: string;
  start_time: string;
  /** Who a broadcast goes to: people who sent these forms, contact form senders, and a typed list. */
  audience_forms: string[];
  audience_inquiries: boolean;
  audience_list: string;
  email_subject: string;
  email_body: string;
  sms_message: string;
  whatsapp_message: string;
  /** A photo or file sent with the WhatsApp message (from the media library), or null. */
  whatsapp_attachment: { id: string; url: string; name: string; isImage: boolean } | null;
}

export const CHANNELS: Array<{ value: CampaignChannel; label: string; icon: string; credential: string }> = [
  { value: "email", label: "Email", icon: "envelope", credential: "smtp" },
  { value: "whatsapp", label: "WhatsApp", icon: "whatsapp", credential: "whatsapp" },
  { value: "sms", label: "SMS", icon: "chat-dots", credential: "twilio" },
];

export const CAMPAIGN_TYPES: Array<{ value: CampaignType; label: string; icon: string; hint: string }> = [
  { value: "immediate", label: "Send Now", icon: "lightning-charge", hint: "Sent to the audience as soon as you save." },
  { value: "scheduled", label: "One-Time", icon: "calendar-event", hint: "Sent once, on the date and time you pick." },
  { value: "interval", label: "Recurring", icon: "arrow-repeat", hint: "Sent again and again: daily, weekly or monthly." },
  { value: "event", label: "Event Only", icon: "bell", hint: "Sent only by the triggers below, to each visitor who sets one off." },
];

export const SMS_LIMIT = 140;
export const DAYS = ["S", "M", "T", "W", "T", "F", "S"];
export const MINUTES = ["00", "10", "20", "30", "40", "50"];

/** Variables every message can use. */
export const VARIABLES = ["{{name}}", "{{email}}", "{{phone}}", "{{site_name}}", "{{site_url}}", "{{unsubscribe_url}}"];
