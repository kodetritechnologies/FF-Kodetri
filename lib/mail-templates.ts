import "server-only";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { fillMailTemplate } from "@/lib/mail-core";
import { MailTemplate } from "@/models/MailTemplate";

const logger = createLogger("mail-templates");

/** Replaces {{name}} style variables. Values are escaped for HTML when `html` is true. */
export const fillTemplate = fillMailTemplate;

/** The newest active template of a type, filled in, or null when there is none. */
export async function renderMailTemplate(
  type: string,
  vars: Record<string, string>,
): Promise<{ title: string; subject: string; html: string } | null> {
  try {
    await connectDb();
    const template = await MailTemplate.findOne({ type, status: "active", deleted_at: null })
      .sort({ updated_at: -1 })
      .lean();
    if (!template || !template.content.trim()) return null;
    return {
      title: template.title,
      subject: fillMailTemplate(template.subject, vars, false),
      html: fillMailTemplate(template.content, vars, true),
    };
  } catch (error) {
    logger.error(`Mail template "${type}" could not be read; the built-in email is used`, error);
    return null;
  }
}
