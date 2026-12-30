import "server-only";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { buildMailBody, dispatchSmtpTransport, type CoreMailInput } from "@/lib/mail-core";
import { renderPlatformMailTemplate } from "@/lib/platform/mail-templates";
import { platformMailConfig } from "@/lib/platform/settings";
import { PlatformMailLog } from "@/models/PlatformMailLog";

const logger = createLogger("platform-mail");

async function logPlatformMail(entry: {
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
    await PlatformMailLog.create({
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
    logger.error("Platform mail log could not be written", error);
  }
}

function wrapPlatformMailHtml(innerHtml: string): string {
  return [
    '<div style="background:#f3f6f4;padding:28px 14px;font-family:Arial,Helvetica,sans-serif;color:#10261a">',
    '<div style="max-width:580px;margin:0 auto;background:#ffffff;border:1px solid #dce4de;border-radius:12px;overflow:hidden">',
    '<div style="background:linear-gradient(135deg,#1d4a26 0%,#2f6b3a 100%);padding:18px 24px;border-bottom:3px solid #f0c35a">',
    '<div style="font-size:16px;font-weight:700;color:#ffffff;letter-spacing:0.2px">Platform Control</div>',
    "</div>",
    `<div style="padding:26px 24px;font-size:15px;line-height:1.6;color:#1f2937">${innerHtml}</div>`,
    '<div style="padding:14px 24px;background:#f8fbf8;border-top:1px solid #e6ede7;font-size:12px;color:#5c6f62">This is an automated platform notification. Never share one-time verification codes with anyone.</div>',
    "</div>",
    "</div>",
  ].join("");
}

/**
 * Sends platform-level emails (Admin OTPs, Super Admin OTPs, password resets, test emails)
 * using Super Admin's configured SMTP credentials (falling back to `.env` only when unset).
 */
export async function sendPlatformMail(original: CoreMailInput): Promise<boolean> {
  const env = getEnv();
  const custom = original.html
    ? { title: original.templateName ?? "Custom", subject: original.subject, html: original.html }
    : original.template
      ? await renderPlatformMailTemplate(original.template.type, original.template.vars)
      : null;
  const rendered = buildMailBody(original, custom, wrapPlatformMailHtml);

  const smtp = await platformMailConfig(env);
  const log = {
    to: original.to,
    source: original.source ?? "Platform",
    subject: rendered.subject,
    template: rendered.templateTitle,
    fromName: smtp.fromName,
    fromAddress: smtp.fromAddress,
    smtpHost: smtp.host ? `${smtp.host}:${smtp.port}` : "",
  };

  if (!smtp.host || !smtp.fromAddress) {
    await logPlatformMail({ ...log, status: "Skipped", error: "Super Admin SMTP is not set up." });
    if (env.NODE_ENV !== "production") {
      console.log(
        `\n[platform-mail skipped — Super Admin SMTP not set up]\nTo: ${original.to}\nSubject: ${rendered.subject}\n\n${rendered.text}\n`,
      );
    }
    logger.warn("Platform email not sent because Super Admin SMTP is not set up", {
      to: original.to,
      subject: rendered.subject,
    });
    return false;
  }

  try {
    await dispatchSmtpTransport(smtp, {
      to: original.to,
      subject: rendered.subject,
      text: rendered.text,
      html: rendered.html,
      defaultFromName: "Platform Control",
    });
    await logPlatformMail({ ...log, status: "Sent" });
    return true;
  } catch (error) {
    logger.error("Platform email could not be sent", error);
    await logPlatformMail({
      ...log,
      status: "Failed",
      error: (error as Error).message || "Unknown error",
    });
    return false;
  }
}
