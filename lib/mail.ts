import nodemailer from "nodemailer";
import { getEnv } from "@/lib/config/env";
import { mailConfig } from "@/lib/credentials";
import { createLogger } from "@/lib/logger";
import { renderMailTemplate } from "@/lib/mail-templates";
import { connectDb } from "@/lib/db";
import { MailLog } from "@/models/MailLog";

const logger = createLogger("mail");

export interface MailInput {
  to: string;
  subject: string;
  /** Plain-text body. Each blank-line-separated block becomes a paragraph in the HTML part. */
  text: string;
  /** Optional button shown under the text. */
  action?: { label: string; url: string };
  /**
   * Use the active Mail Template of this type when there is one, filled with these values.
   * Without such a template the subject and text above are sent.
   */
  template?: { type: string; vars: Record<string, string> };
  /** Shown in Mail Logs: what sent the email, e.g. "Password reset". */
  source?: string;
  /** Ready HTML body (already cleaned). The text version is made from it. */
  html?: string;
  /** Name shown in Mail Logs' Template column when `html` is given. */
  templateName?: string;
}

/** Records the attempt in Mail Logs. Never throws: a log problem must not stop an email. */
async function logMail(entry: {
  to: string;
  source: string;
  subject: string;
  template: string;
  status: "Sent" | "Failed" | "Skipped";
  fromName: string;
  fromAddress: string;
  smtpHost: string;
  error?: string;
}) {
  try {
    await connectDb();
    await MailLog.create({
      to: entry.to,
      source: entry.source,
      subject: entry.subject.slice(0, 300),
      template: entry.template,
      status: entry.status,
      from_name: entry.fromName,
      from_address: entry.fromAddress,
      smtp_host: entry.smtpHost,
      error: (entry.error ?? "").slice(0, 1000),
    });
  } catch (error) {
    logger.error("Mail log could not be written", error);
  }
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Plain-text version of a template's HTML, for mail apps that do not show HTML. */
function htmlToText(html: string): string {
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

function wrapHtml(body: string): string {
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111827;max-width:560px;margin:0 auto;padding:24px">${body}</div>`;
}

function renderHtml(input: MailInput): string {
  const paragraphs = input.text
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 16px">${escapeHtml(block).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const button = input.action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(input.action.url)}" style="background:#111827;color:#ffffff;padding:10px 18px;border-radius:6px;text-decoration:none;display:inline-block">${escapeHtml(input.action.label)}</a></p>
       <p style="margin:0;color:#6b7280;font-size:13px">If the button does not work, copy this link:<br>${escapeHtml(input.action.url)}</p>`
    : "";
  return `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111827;max-width:560px;margin:0 auto;padding:24px">${paragraphs}${button}</div>`;
}

/**
 * Sends one email straight over SMTP. Returns false instead of throwing, so a mail problem
 * never breaks the action that triggered it. Every attempt is recorded in Mail Logs.
 */
export async function sendMail(original: MailInput): Promise<boolean> {
  const env = getEnv();
  const custom = original.html
    ? { title: original.templateName ?? "Custom", subject: original.subject, html: original.html }
    : original.template
      ? await renderMailTemplate(original.template.type, original.template.vars)
      : null;
  const input: MailInput = custom
    ? {
        ...original,
        subject: custom.subject || original.subject,
        text: htmlToText(custom.html),
        action: undefined,
      }
    : original;
  const text = input.action
    ? `${input.text}\n\n${input.action.label}: ${input.action.url}`
    : input.text;

  const smtp = await mailConfig(env);
  const log = {
    to: input.to,
    source: original.source ?? "System",
    subject: input.subject,
    template: custom ? custom.title : "Built-in",
    fromName: smtp.fromName,
    fromAddress: smtp.fromAddress,
    smtpHost: smtp.host ? `${smtp.host}:${smtp.port}` : "",
  };
  if (!smtp.host || !smtp.fromAddress) {
    await logMail({ ...log, status: "Skipped", error: "SMTP is not set up." });
    // No SMTP yet: in development, print the message so links can still be used.
    if (env.NODE_ENV !== "production") {
      console.log(
        `\n[mail not sent — SMTP is not set up]\nTo: ${input.to}\nSubject: ${input.subject}\n\n${text}\n`,
      );
    }
    logger.warn("Email not sent because SMTP is not set up", {
      to: input.to,
      subject: input.subject,
    });
    return false;
  }

  try {
    // Port 587 uses STARTTLS (upgrade after plain greeting), whereas port 465 uses implicit TLS.
    const implicitTls = smtp.port === 465 ? true : smtp.port === 587 ? false : smtp.secure;
    const transport = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: implicitTls,
      ...(smtp.port === 587 && smtp.secure ? { requireTLS: true } : {}),
      auth: smtp.user ? { user: smtp.user, pass: smtp.pass } : undefined,
    });
    await transport.sendMail({
      from: { name: smtp.fromName || "Website", address: smtp.fromAddress },
      to: input.to,
      subject: input.subject,
      text,
      html: custom ? wrapHtml(custom.html) : renderHtml(input),
    });
    await logMail({ ...log, status: "Sent" });
    return true;
  } catch (error) {
    logger.error("Email could not be sent", error);
    await logMail({ ...log, status: "Failed", error: (error as Error).message || "Unknown error" });
    return false;
  }
}
