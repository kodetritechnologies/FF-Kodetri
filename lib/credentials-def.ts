/**
 * The services under Website Settings → Credentials Setting. Plain data, so the admin screen
 * (browser) and the server share one list. Secret fields are stored encrypted and never sent
 * back to the browser.
 */
export type CredentialKind = "smtp" | "msg91" | "twilio" | "shiprocket" | "whatsapp" | "recaptcha" | "ai";

export interface CredentialField {
  name: string;
  label: string;
  type: "text" | "number" | "email" | "url" | "password" | "switch" | "select";
  /** For "select": the choices. */
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  /** Stored encrypted; the screen only shows whether it is saved. */
  secret?: boolean;
  /** Needed when the service is switched on. */
  required?: boolean;
  /** Takes half the card width. */
  half?: boolean;
  /** Extra check: a comma-separated list of emails, or phone numbers with the country code. */
  check?: "emails" | "phones";
  help?: string;
}

export interface CredentialDef {
  kind: CredentialKind;
  title: string;
  button: string;
  savedMessage: string;
  /** What the system does with it today, shown under the title. */
  note: string;
  fields: CredentialField[];
}

export const CREDENTIALS: CredentialDef[] = [
  {
    kind: "smtp",
    title: "Mail (SMTP) Settings",
    button: "Save SMTP Settings",
    savedMessage: "SMTP mail settings saved!",
    note: "When this is on, all website emails (customer OTPs, order updates, password resets, notifications) are sent with your own SMTP settings. When off, Super Admin's platform SMTP is used automatically as fallback.",
    fields: [
      {
        name: "host",
        label: "SMTP Host",
        type: "text",
        placeholder: "e.g., smtp.example.com",
        required: true,
        half: true,
      },
      {
        name: "port",
        label: "SMTP Port",
        type: "number",
        placeholder: "e.g., 587",
        required: true,
        half: true,
      },
      {
        name: "fromName",
        label: "From Name",
        type: "text",
        placeholder: "e.g., no-reply",
        half: true,
      },
      {
        name: "fromAddress",
        label: "From Email Address",
        type: "email",
        placeholder: "e.g., no-reply@example.com",
        required: true,
        half: true,
      },
      {
        name: "user",
        label: "SMTP User (Auth)",
        type: "text",
        placeholder: "e.g., user@example.com",
        half: true,
      },
      {
        name: "pass",
        label: "SMTP Password (Auth)",
        type: "password",
        placeholder: "••••••••",
        secret: true,
        half: true,
      },
      {
        name: "secure",
        label: "Use Secure (TLS/SSL)",
        type: "switch",
        help: "Use implicit TLS/SSL (port 465). Port 587 upgrades via STARTTLS automatically.",
      },
    ],
  },
  {
    kind: "msg91",
    title: "MSG91 Settings",
    button: "Save MSG91 Settings",
    savedMessage: "MSG91 settings saved!",
    note: "Saved for SMS notifications.",
    fields: [
      { name: "authkey", label: "Auth Key", type: "password", secret: true, required: true },
      { name: "sender", label: "Sender ID", type: "text", half: true },
      { name: "route", label: "Route", type: "text", half: true },
      { name: "country", label: "Country", type: "text", half: true },
      { name: "flow_id", label: "Flow ID", type: "text", half: true },
    ],
  },
  {
    kind: "twilio",
    title: "Twilio Settings",
    button: "Save Twilio Settings",
    savedMessage: "Twilio settings saved!",
    note: "When this is on, notifications are also sent by SMS to the admins (the phone number in their profile).",
    fields: [
      { name: "account_sid", label: "Account SID", type: "text", required: true },
      { name: "auth_token", label: "Auth Token", type: "password", secret: true, required: true },
      {
        name: "phone_number",
        label: "Twilio Phone Number",
        type: "text",
        placeholder: "e.g., +15551234567",
        required: true,
      },
    ],
  },
  {
    kind: "shiprocket",
    title: "Shiprocket Settings",
    button: "Save Shiprocket",
    savedMessage: "Shiprocket settings saved!",
    note: "Saved for shipping (online store).",
    fields: [
      { name: "email", label: "Email", type: "email", required: true },
      { name: "password", label: "Password", type: "password", secret: true, required: true },
      { name: "postal_code", label: "Postal Code", type: "text" },
    ],
  },
  {
    kind: "whatsapp",
    title: "WhatsApp Cloud API",
    button: "Save WhatsApp Settings",
    savedMessage: "WhatsApp settings saved!",
    note: "When this is on, notifications are also sent on WhatsApp to the admins (the phone number in their profile), and order updates to customers if switched on below. WhatsApp only delivers plain messages to people who wrote to your number in the last 24 hours, so set an approved template.",
    fields: [
      {
        name: "base_url",
        label: "Base URL",
        type: "url",
        placeholder: "https://graph.facebook.com",
        half: true,
      },
      {
        name: "api_version",
        label: "API Version",
        type: "text",
        placeholder: "e.g., v18.0",
        half: true,
      },
      {
        name: "access_token",
        label: "Access Token",
        type: "password",
        secret: true,
        required: true,
      },
      {
        name: "phone_number_id",
        label: "Phone Number ID",
        type: "text",
        required: true,
        half: true,
      },
      { name: "waba_id", label: "WABA ID", type: "text", half: true },
      {
        name: "template_name",
        label: "Message Template Name",
        type: "text",
        placeholder: "e.g., store_notification",
        half: true,
        help: "An approved template with one body variable {{1}}; the message goes into it. Empty: plain text (delivered only within 24 hours of the person's last message).",
      },
      {
        name: "template_language",
        label: "Template Language",
        type: "text",
        placeholder: "en_US",
        half: true,
      },
      {
        name: "customer_updates",
        label: "Send order updates to customers on WhatsApp (placed, confirmed, shipped, delivered, cancelled, refunded)",
        type: "switch",
      },
      {
        name: "customer_template",
        label: "Customer Template Name",
        type: "text",
        placeholder: "Empty: the template above",
        half: true,
      },
      {
        name: "default_country_code",
        label: "Default Country Code",
        type: "number",
        placeholder: "91",
        half: true,
        help: "Added to customer numbers written without a country code.",
      },
      {
        name: "webhook_verify_token",
        label: "Webhook Verify Token",
        type: "password",
        secret: true,
      },
    ],
  },
  {
    kind: "recaptcha",
    title: "Google reCAPTCHA v3",
    button: "Save reCAPTCHA",
    savedMessage: "Google reCAPTCHA settings saved!",
    note: "When this is on, the website's contact forms are checked by reCAPTCHA v3 to stop spam.",
    fields: [
      { name: "site_key", label: "Site Key", type: "text", required: true },
      { name: "secret_key", label: "Secret Key", type: "password", secret: true, required: true },
    ],
  },
  {
    kind: "ai",
    title: "AI (Generate content)",
    button: "Save AI Settings",
    savedMessage: "AI settings saved!",
    note: "When this is on, the ✨ AI Generate buttons (Mail Templates, Form Builder, form emails, Marketing) and the product ✨ AI Assistant write drafts for you. Your prompts and the website name are sent to the provider you choose.",
    fields: [
      {
        name: "provider",
        label: "AI Provider",
        type: "select",
        required: true,
        half: true,
        options: [
          { value: "anthropic", label: "Anthropic (Claude)" },
          { value: "openai", label: "OpenAI" },
          { value: "gemini", label: "Google Gemini" },
          { value: "ollama", label: "Ollama (on your server)" },
          { value: "custom", label: "Other OpenAI-compatible" },
        ],
      },
      {
        name: "model",
        label: "Model",
        type: "text",
        required: true,
        half: true,
        placeholder: "e.g. claude-sonnet-5-5, gpt-4o-mini, gemini-2.0-flash",
        help: "The model name exactly as the provider writes it.",
      },
      { name: "api_key", label: "API Key", type: "password", secret: true, help: "Not needed for Ollama." },
      {
        name: "host",
        label: "Host URL",
        type: "url",
        placeholder: "e.g. http://localhost:11434/v1",
        help: "Only for Ollama and other OpenAI-compatible services. Leave empty for the others.",
      },
    ],
  },
];

export const credentialDef = (kind: string) => CREDENTIALS.find((def) => def.kind === kind);

/** What the browser gets: plain values, and for secrets only whether one is saved. */
export interface CredentialView {
  enabled: boolean;
  values: Record<string, string | boolean>;
  savedSecrets: string[];
}
