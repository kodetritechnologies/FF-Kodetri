import "server-only";
import { activeCredential } from "@/lib/credentials";

/** "+91 98765-43210" → "+919876543210"; null when the number has no country code. */
export function normalizePhone(value: string): string | null {
  const phone = String(value ?? "").replace(/[\s().-]/g, "");
  return /^\+\d{7,15}$/.test(phone) ? phone : null;
}

/** Sends one SMS with Twilio (Credentials Setting). Does nothing when Twilio is off; throws on a failed send. */
export async function sendSms(to: string, body: string): Promise<void> {
  const twilio = await activeCredential("twilio");
  if (!twilio) return;
  const sid = String(twilio.account_sid);
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${twilio.auth_token}`).toString("base64")}`,
      },
      body: new URLSearchParams({
        To: to,
        From: String(twilio.phone_number),
        Body: body.slice(0, 1500),
      }),
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok)
    throw new Error(`Twilio answered ${response.status}: ${(await response.text()).slice(0, 200)}`);
}

/** Sends one WhatsApp text with the WhatsApp Cloud API (Credentials Setting). Throws on a failed send. */
/** Template parameters may not hold new lines, tabs or long runs of spaces. */
const templateText = (text: string) => text.replace(/[\r\n\t]+/g, " | ").replace(/ {4,}/g, "   ").trim().slice(0, 1000);

/** A clear reason from a WhatsApp Cloud API error answer. */
function whatsappError(status: number, raw: string): string {
  let error: { code?: number; message?: string; error_data?: { details?: string } } = {};
  try {
    error = (JSON.parse(raw) as { error?: typeof error }).error ?? {};
  } catch {
    // not JSON
  }
  if (error.code === 131047) return "WhatsApp did not deliver it: the person has not written to your number in the last 24 hours. Set an approved message template in Credentials Setting.";
  if (error.code === 132001) return "WhatsApp did not find the message template (check its name and language, and that it is approved).";
  if (error.code === 190) return "The WhatsApp access token is not valid or has expired.";
  const detail = error.error_data?.details || error.message || raw.slice(0, 200);
  return `WhatsApp answered ${status}${error.code ? ` (code ${error.code})` : ""}: ${detail}`;
}

/**
 * Sends one WhatsApp message through the Cloud API. With a template name set the message goes
 * into the template's {{1}}, which WhatsApp delivers at any time; without one it is plain text.
 */
export interface WhatsappAttachment {
  /** A public address WhatsApp downloads the file from. */
  link: string;
  kind: "image" | "document";
  filename: string;
}

export async function sendWhatsapp(to: string, body: string, audience: "admin" | "customer" = "admin", attachment?: WhatsappAttachment | null): Promise<void> {
  const config = await activeCredential("whatsapp");
  if (!config) return;
  const base = String(config.base_url || "https://graph.facebook.com").replace(/\/+$/, "");
  const version = String(config.api_version || "v18.0");
  const template = String((audience === "customer" && config.customer_template) || config.template_name || "").trim();
  const message = /^[a-z0-9_]{1,512}$/.test(template)
    ? { type: "template", template: { name: template, language: { code: String(config.template_language || "en_US").trim() }, components: [{ type: "body", parameters: [{ type: "text", text: templateText(body) }] }] } }
    : { type: "text", text: { body: body.slice(0, 4000) } };
  const post = async (payload: Record<string, unknown>) => {
    const response = await fetch(`${base}/${encodeURIComponent(version)}/${encodeURIComponent(String(config.phone_number_id))}/messages`, {
      method: "POST",
      headers: { Authorization: `Bearer ${config.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messaging_product: "whatsapp", to: to.replace(/[^\d]/g, ""), ...payload }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(whatsappError(response.status, await response.text()));
  };
  if (!attachment) return post(message);
  const media = attachment.kind === "image" ? { link: attachment.link } : { link: attachment.link, filename: attachment.filename.slice(0, 200) };
  // A template carries the text; the file follows it. Without a template the text is the file's caption.
  if (message.type === "template") {
    await post(message);
    return post({ type: attachment.kind, [attachment.kind]: media });
  }
  return post({ type: attachment.kind, [attachment.kind]: { ...media, caption: body.slice(0, 1024) } });
}

/**
 * A customer's number in international form, for WhatsApp: "+91 98765 43210", "9876543210"
 * (with the default country code) or "09876543210". Empty when it cannot be one.
 */
export function whatsappNumber(phone: string, countryCode: string): string {
  const raw = String(phone ?? "").trim();
  let digits = raw.replace(/[^\d]/g, "");
  if (raw.startsWith("+") || raw.startsWith("00")) digits = digits.replace(/^00/, "");
  else if (countryCode && /^\d{1,4}$/.test(countryCode)) {
    digits = digits.replace(/^0+/, "");
    if (digits.length <= 10) digits = `${countryCode}${digits}`;
  }
  return /^\d{8,15}$/.test(digits) ? `+${digits}` : "";
}

