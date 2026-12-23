import "server-only";
import { activeCredential, mailConfig } from "@/lib/credentials";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { telegramReady } from "@/lib/telegram";
import { enqueue } from "@/lib/jobs/queue";
import { getSiteUrl } from "@/lib/site";
import { addToBell } from "./inbox";
import { Admin } from "@/models/Admin";
import { Role } from "@/models/Role";
import { NOTIFY_EVENTS, type NotifyEvent } from "./events";
import { getChannelMatrix } from "./settings";

const logger = createLogger("notify");

/** Who gets notifications: every active admin with full access. This is a single website, so it is its admins. */
async function notificationAdmins(): Promise<Array<{ email: string; phone: string }>> {
  await connectDb();
  const roles = await Role.find({ full_access: true }).select("_id").lean();
  const admins = await Admin.find({
    role: { $in: roles.map((role) => role._id) },
    status: "active",
  })
    .select("email phone")
    .lean();
  return admins.map((admin) => ({
    email: admin.email ?? "",
    // SMS and WhatsApp need the country code; numbers saved without one are skipped.
    phone: String(admin.phone ?? "").replace(/[\s()-]/g, ""),
  }));
}

/** Where a bell entry belongs: who may see it, its icon. */
export interface InboxOptions {
  module?: string;
  icon?: string;
  /** Path inside the admin panel; taken from the link when left out. */
  href?: string;
}

/**
 * Sends an event on every channel that is set up under Credentials Setting and switched on for
 * this event under Settings → Notification Settings:
 * email (SMTP), SMS (Twilio), WhatsApp (WhatsApp Cloud API) and Telegram (a connected bot),
 * and adds it to the header bell. Email, SMS and WhatsApp go to the full-access admins (their
 * email and profile phone number). Each message is a background job, tried again when it fails.
 * Never throws: a failed notification is logged and must not affect what caused it.
 */
export async function notify(
  event: NotifyEvent,
  message: { subject: string; text: string; link?: string },
  /** "skipEmail": the caller sends its own email (for example a form's own recipients). */
  options: { skipEmail?: boolean; inbox?: InboxOptions } = {},
): Promise<void> {
  try {
    const label = NOTIFY_EVENTS.find((item) => item.key === event)?.label ?? event;
    const base = await getSiteUrl();
    const href = options.inbox?.href ?? (message.link?.startsWith(base) ? message.link.slice(base.length) : message.link ?? "");
    await addToBell({ event, title: message.subject, text: message.text.split("\n").slice(0, 3).join(" · "), link: href.startsWith("/admin") ? href : "", icon: options.inbox?.icon ?? "bell", module: options.inbox?.module ?? "Dashboard" });

    const [admins, twilio, whatsapp, telegram, matrix] = await Promise.all([
      notificationAdmins(),
      activeCredential("twilio").catch(() => null),
      activeCredential("whatsapp").catch(() => null),
      telegramReady().catch(() => false),
      getChannelMatrix().catch(() => null),
    ]);
    const on = matrix?.[event] ?? { email: true, sms: true, whatsapp: true, telegram: true };
    const mail = await mailConfig(getEnv());
    const short = `${message.subject}\n${message.text}${message.link ? `\n${message.link}` : ""}`;
    if (on.email && mail.host && mail.fromAddress && !options.skipEmail)
      for (const { email: to } of admins.filter((admin) => admin.email))
        await enqueue("notify.email", { source: `Notification: ${label}`, to, subject: message.subject, text: message.text, link: message.link ?? "" }, { label: `${label}: email to ${to}` });
    const phones = admins.map((admin) => admin.phone).filter((phone) => /^\+\d{7,15}$/.test(phone));
    if (on.sms && twilio) for (const to of phones) await enqueue("notify.sms", { to, body: short }, { label: `${label}: SMS to ${to}` });
    if (on.whatsapp && whatsapp) for (const to of phones) await enqueue("notify.whatsapp", { to, body: short }, { label: `${label}: WhatsApp to ${to}` });
    if (on.telegram && telegram) await enqueue("notify.telegram", { text: short }, { label: `${label}: Telegram` });
  } catch (error) {
    logger.error(`Notification "${event}" failed`, error);
  }
}
