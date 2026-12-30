import "server-only";
import { buildMailBody, dispatchSmtpTransport, type CoreMailInput } from "@/lib/mail-core";
import { getEnv } from "@/lib/config/env";
import { mailConfig } from "@/lib/credentials";
import { createLogger } from "@/lib/logger";
import { renderMailTemplate } from "@/lib/mail-templates";
import { connectDb } from "@/lib/db";
import { MailLog } from "@/models/MailLog";

const logger = createLogger("mail");

export type MailInput = CoreMailInput;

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

/**
 * Sends one email straight over SMTP. Returns false instead of throwing, so a mail problem
 * never breaks the action that triggered it. Every attempt is recorded in Mail Logs.
 */
export async function sendMail(original: MailInput): Promise<boolean> {
  const env = getEnv();
  const fromTemplate = original.template
    ? await renderMailTemplate(original.template.type, original.template.vars)
    : null;
  const custom =
    fromTemplate ??
    (original.html
      ? { title: original.templateName ?? "Custom", subject: original.subject, html: original.html }
      : null);
  const rendered = buildMailBody(original, custom);

  const smtp = await mailConfig(env);
  const isPlatformFallback = smtp.source === "super_admin";
  const log = {
    to: original.to,
    source: original.source ?? "System",
    subject: rendered.subject,
    template: rendered.templateTitle,
    fromName: isPlatformFallback ? smtp.fromName || "Platform" : smtp.fromName,
    fromAddress: isPlatformFallback ? "Super Admin Platform SMTP" : smtp.fromAddress,
    smtpHost: isPlatformFallback
      ? "Platform SMTP Fallback"
      : smtp.host
        ? `${smtp.host}:${smtp.port}`
        : "",
  };
  if (!smtp.host || !smtp.fromAddress) {
    await logMail({ ...log, status: "Skipped", error: "SMTP is not set up." });
    if (env.NODE_ENV !== "production") {
      console.log(
        `\n[mail not sent — SMTP is not set up]\nTo: ${original.to}\nSubject: ${rendered.subject}\n\n${rendered.text}\n`,
      );
    }
    logger.warn("Email not sent because SMTP is not set up", {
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
      defaultFromName: "Website",
    });
    await logMail({ ...log, status: "Sent" });
    return true;
  } catch (error) {
    logger.error("Email could not be sent", error);
    await logMail({ ...log, status: "Failed", error: (error as Error).message || "Unknown error" });
    return false;
  }
}
