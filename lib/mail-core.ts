import "server-only";
import nodemailer from "nodemailer";

export interface SmtpTransportConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromAddress: string;
}

export interface CoreMailInput {
  to: string;
  subject: string;
  text: string;
  action?: { label: string; url: string };
  template?: { type: string; vars: Record<string, string> };
  source?: string;
  html?: string;
  templateName?: string;
}

export interface RenderedMailBody {
  subject: string;
  text: string;
  html: string;
  templateTitle: string;
}

export const escapeMailHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Replaces {{var}} placeholders; links become clickable anchors in HTML output. */
export function fillMailTemplate(
  text: string,
  vars: Record<string, string>,
  html: boolean,
): string {
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (match, key: string) => {
    const value = vars[key.toLowerCase()];
    if (value === undefined) return match;
    if (!html) return value;
    return /^https?:\/\//.test(value)
      ? `<a href="${escapeMailHtml(value)}">${escapeMailHtml(value)}</a>`
      : escapeMailHtml(value);
  });
}

/** Plain-text fallback from template HTML. */
export function mailHtmlToText(html: string): string {
  return html
    .replace(/<a [^>]*href="([^"]+)"[^>]*>(.*?)<\/a>/gi, (_, href: string, label: string) =>
      label.replace(/<[^>]*>/g, "") === href ? href : `${label} (${href})`,
    )
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function wrapMailHtml(body: string): string {
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111827;max-width:560px;margin:0 auto;padding:24px">${body}</div>`;
}

function renderBuiltinInnerHtml(input: CoreMailInput): string {
  const paragraphs = input.text
    .split(/\n{2,}/)
    .map(
      (block) =>
        `<p style="margin:0 0 16px">${escapeMailHtml(block).replace(/\n/g, "<br>")}</p>`,
    )
    .join("");
  const button = input.action
    ? `<p style="margin:24px 0"><a href="${escapeMailHtml(input.action.url)}" style="background:#1d4a26;color:#ffffff;padding:11px 20px;border-radius:8px;text-decoration:none;font-weight:600;display:inline-block">${escapeMailHtml(input.action.label)}</a></p>
       <p style="margin:0;color:#6b7280;font-size:13px">If the button does not work, copy this link:<br>${escapeMailHtml(input.action.url)}</p>`
    : "";
  return `${paragraphs}${button}`;
}

export function renderBuiltinMailHtml(input: CoreMailInput): string {
  return wrapMailHtml(renderBuiltinInnerHtml(input));
}

export function buildMailBody(
  original: CoreMailInput,
  custom: { title: string; subject: string; html: string } | null,
  wrap: (innerHtml: string) => string = wrapMailHtml,
): RenderedMailBody {
  if (custom) {
    return {
      subject: custom.subject || original.subject,
      text: mailHtmlToText(custom.html),
      html: wrap(custom.html),
      templateTitle: custom.title,
    };
  }
  const text = original.action
    ? `${original.text}\n\n${original.action.label}: ${original.action.url}`
    : original.text;
  return {
    subject: original.subject,
    text,
    html: wrap(renderBuiltinInnerHtml(original)),
    templateTitle: "Built-in",
  };
}

export async function dispatchSmtpTransport(
  smtp: SmtpTransportConfig,
  params: { to: string; subject: string; text: string; html: string; defaultFromName?: string },
): Promise<void> {
  // Port 587 uses STARTTLS, while port 465 uses implicit TLS.
  const implicitTls = smtp.port === 465 ? true : smtp.port === 587 ? false : smtp.secure;
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    secure: implicitTls,
    ...(smtp.port === 587 && smtp.secure ? { requireTLS: true } : {}),
    auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
  });
  await transport.sendMail({
    from: { name: smtp.fromName || params.defaultFromName || "Platform", address: smtp.fromAddress },
    to: params.to,
    subject: params.subject,
    text: params.text,
    html: params.html,
  });
}
