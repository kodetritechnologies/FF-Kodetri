import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { activeCredential, mailConfig } from "@/lib/credentials";
import { getEnv } from "@/lib/config/env";
import { NOTIFY_CHANNELS, NOTIFY_EVENTS } from "@/lib/notifications/events";
import { getChannelMatrix } from "@/lib/notifications/settings";
import { can } from "@/lib/permissions";
import { isStore } from "@/lib/store/site";
import { telegramReady } from "@/lib/telegram";
import { ChannelGrid } from "./channel-grid";

export const metadata: Metadata = { title: "Notification Settings" };
export const dynamic = "force-dynamic";

export default async function NotificationSettingsPage() {
  const admin = await requirePermission("Setting", "view");
  const [matrix, store, mail, twilio, whatsapp, telegram] = await Promise.all([
    getChannelMatrix(),
    isStore(),
    mailConfig(getEnv()),
    activeCredential("twilio").catch(() => null),
    activeCredential("whatsapp").catch(() => null),
    telegramReady().catch(() => false),
  ]);
  const ready = { email: Boolean(mail.host && mail.fromAddress), sms: Boolean(twilio), whatsapp: Boolean(whatsapp), telegram: Boolean(telegram) };
  const events = NOTIFY_EVENTS.filter((event) => event.sent && (store || !event.storeOnly)).map((event) => ({ key: event.key, label: event.label }));
  return <ChannelGrid initial={matrix} events={events} channels={NOTIFY_CHANNELS.map((channel) => ({ ...channel, ready: ready[channel.key] }))} readOnly={!can(admin.access, "Setting", "update")} />;
}
