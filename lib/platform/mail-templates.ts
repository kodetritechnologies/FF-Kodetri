import "server-only";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { fillMailTemplate } from "@/lib/mail-core";
import { DEFAULT_PLATFORM_TEMPLATES } from "@/lib/platform/mail-templates-def";
import { getPlatformSetting, savePlatformSetting } from "@/lib/platform/settings";
import { PlatformMailTemplate } from "@/models/PlatformMailTemplate";

const logger = createLogger("platform-mail-templates");
const SEEDED_KEY = "platform-mail-templates:seeded";

/**
 * Seeds default Super Admin email templates (`admin_login_otp`, `admin_register_otp`,
 * `super_admin_login_otp`, `admin_password_reset`, `admin_welcome`). Automatically runs once;
 * pass `force: true` from Super Admin to restore any missing default templates.
 */
export async function ensurePlatformMailTemplatesSeeded(options?: {
  force?: boolean;
}): Promise<number> {
  await connectDb();
  const force = options?.force === true;
  if (!force) {
    const seeded = await getPlatformSetting<boolean>(SEEDED_KEY);
    if (seeded) return 0;
  }

  let created = 0;
  const existingTypes = new Set(
    (await PlatformMailTemplate.distinct("type", { deleted_at: null })) as string[],
  );

  for (const tpl of DEFAULT_PLATFORM_TEMPLATES) {
    if (existingTypes.has(tpl.type)) continue;
    await PlatformMailTemplate.create({
      title: tpl.title,
      type: tpl.type,
      subject: tpl.subject,
      content: tpl.content,
      status: "active",
    });
    created += 1;
  }

  await savePlatformSetting(SEEDED_KEY, true);
  return created;
}

/** Newest active Super Admin mail template for `type`, filled with `vars`, or null. */
export async function renderPlatformMailTemplate(
  type: string,
  vars: Record<string, string>,
): Promise<{ title: string; subject: string; html: string } | null> {
  try {
    await ensurePlatformMailTemplatesSeeded();
    const template = await PlatformMailTemplate.findOne({ type, status: "active", deleted_at: null })
      .sort({ updated_at: -1 })
      .lean();
    if (!template || !template.content.trim()) return null;
    return {
      title: template.title,
      subject: fillMailTemplate(template.subject, vars, false),
      html: fillMailTemplate(template.content, vars, true),
    };
  } catch (error) {
    logger.error(`Platform mail template "${type}" failed to load; using built-in copy`, error);
    return null;
  }
}
