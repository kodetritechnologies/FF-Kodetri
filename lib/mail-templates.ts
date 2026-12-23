import "server-only";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { MailTemplate } from "@/models/MailTemplate";

const logger = createLogger("mail-templates");

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Replaces {{name}} style variables. Values are escaped for HTML when `html` is true. */
export function fillTemplate(text: string, vars: Record<string, string>, html: boolean): string {
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (match, key: string) => {
    const value = vars[key.toLowerCase()];
    if (value === undefined) return match;
    if (!html) return value;
    // A link variable used as plain text becomes a clickable link.
    return /^https?:\/\//.test(value)
      ? `<a href="${escapeHtml(value)}">${escapeHtml(value)}</a>`
      : escapeHtml(value);
  });
}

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
      subject: fillTemplate(template.subject, vars, false),
      html: fillTemplate(template.content, vars, true),
    };
  } catch (error) {
    logger.error(`Mail template "${type}" could not be read; the built-in email is used`, error);
    return null;
  }
}
