import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { telegramView } from "@/lib/telegram";
import { TelegramWizard } from "./telegram-wizard";

export const metadata: Metadata = { title: "Telegram Notification Setup" };
export const dynamic = "force-dynamic";

export default async function TelegramPage() {
  const admin = await requirePermission("Setting", "view");
  const [view, site] = await Promise.all([telegramView(), getSite()]);
  return (
    <TelegramWizard
      initial={view}
      siteName={site?.name ?? "website"}
      readOnly={!can(admin.access, "Setting", "update")}
    />
  );
}
