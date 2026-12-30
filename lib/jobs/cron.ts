import "server-only";
import { Types } from "mongoose";
import { dayIn, startOfDay } from "@/lib/analytics/stats";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { runDueCampaigns } from "@/lib/marketing/send";
import { notify } from "@/lib/notifications";
import { zonedTime } from "@/lib/marketing/schedule";
import { getSite } from "@/lib/site";
import {
  getWebsiteContext,
  resolveWebsiteContext,
  resolveWebsitesAdminState,
  runWithoutWebsiteScope,
  runWithWebsite,
  toWebsiteContext,
} from "@/lib/tenant/context";
import { CronState } from "@/models/CronState";
import { FormSubmission } from "@/models/FormSubmission";
import { Inquiry } from "@/models/Inquiry";
import { PageView } from "@/models/PageView";
import { Session } from "@/models/Session";
import { SupportTicket } from "@/models/SupportTicket";
import { Website } from "@/models/Website";

const logger = createLogger("cron");

export interface CronTask {
  key: string;
  name: string;
  schedule: string;
  everyMs?: number;
  dailyAt?: string;
  /** "site" runs inside each active Website's scope; "global" runs once across the whole platform. */
  scope?: "site" | "global";
  run: () => Promise<string>;
}

const addDays = (day: string, days: number) => {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};

async function dailySummary(): Promise<string> {
  const site = await getSite();
  const timeZone = site?.timezone ?? "UTC";
  const today = dayIn(new Date(), timeZone);
  const day = addDays(today, -1);
  const range = { $gte: startOfDay(day, timeZone), $lt: startOfDay(today, timeZone) };
  const [views, visitors, inquiries, submissions, tickets, countries, devices] = await Promise.all([
    PageView.countDocuments({ created_at: range }),
    PageView.distinct("visitor", { created_at: range }),
    Inquiry.countDocuments({ created_at: range }),
    FormSubmission.countDocuments({ created_at: range }),
    SupportTicket.countDocuments({ created_at: range }),
    PageView.aggregate<{ _id: string; n: number }>([{ $match: { created_at: range } }, { $group: { _id: "$country", n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 2 }]),
    PageView.aggregate<{ _id: string; n: number }>([{ $match: { created_at: range } }, { $group: { _id: "$device", n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 2 }]),
  ]);
  const names = new Intl.DisplayNames(["en"], { type: "region" });
  const lines = [
    `Unique Visitors: ${visitors.length}`,
    `Total Page Views: ${views}`,
    `New Inquiries: ${inquiries}`,
    `Form Submissions: ${submissions}`,
    `Support Tickets: ${tickets}`,
    countries.length ? `Top Countries: ${countries.map((row) => `${/^[A-Z]{2}$/.test(row._id) ? names.of(row._id) : "Unknown"} (${row.n})`).join(", ")}` : "",
    devices.length ? `Top Devices: ${devices.map((row) => `${row._id} (${row.n})`).join(", ")}` : "",
  ].filter(Boolean);
  const label = new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  await notify("daily_stats", { subject: `Daily Performance Summary · ${label}`, text: lines.join("\n") }, { inbox: { module: "Dashboard", icon: "bar-chart", href: "/admin/traffic-analytics?preset=yesterday" } });
  return lines.slice(0, 3).join(", ");
}

export const CRON_TASKS: CronTask[] = [
  {
    key: "marketing.campaigns",
    name: "Send scheduled marketing campaigns",
    schedule: "Every minute",
    everyMs: 60_000,
    scope: "site",
    run: async () => `${await runDueCampaigns()} campaign(s) sent`,
  },
  {
    key: "sessions.cleanup",
    name: "Remove expired sign-in sessions",
    schedule: "Every hour",
    everyMs: 60 * 60_000,
    scope: "global",
    run: async () => {
      await connectDb();
      const result = await Session.deleteMany({ expires_at: { $lt: new Date() } }).setOptions({ skipWebsiteScope: true });
      return `${result.deletedCount} expired session(s) removed`;
    },
  },
  {
    key: "store.publish-products",
    name: "Publish Coming Soon products when their date comes",
    schedule: "Every minute",
    everyMs: 60_000,
    scope: "site",
    run: async () => {
      const { publishDueProducts } = await import("@/lib/store/products");
      return `${await publishDueProducts()} product(s) published`;
    },
  },
  {
    key: "mobile.builds",
    name: "Start waiting mobile app builds; mark builds stopped by a restart as failed",
    schedule: "Every minute",
    everyMs: 60_000,
    scope: "global",
    run: async () => {
      const { runNextBuild } = await import("@/lib/mobile-app/builder");
      const started = await runNextBuild();
      return started ? `Build ${started} started` : "Nothing to start";
    },
  },
  {
    key: "store.cancel-abandoned",
    name: "Cancel unpaid online orders after an hour (stock is sold again)",
    schedule: "Every 10 minutes",
    everyMs: 10 * 60_000,
    scope: "site",
    run: async () => {
      const { cancelAbandonedOrders } = await import("@/lib/store/orders");
      return `${await cancelAbandonedOrders()} unpaid order(s) cancelled`;
    },
  },
  {
    key: "theme.backups.cleanup",
    name: "Remove Code Editor backups older than 30 days",
    schedule: "Every day",
    everyMs: 24 * 60 * 60_000,
    scope: "site",
    run: async () => {
      const { cleanupBackups } = await import("@/lib/theme-editor/files");
      return `${cleanupBackups()} old backup(s) removed`;
    },
  },
  {
    key: "daily.summary",
    name: "Daily Performance Summary to the admins",
    schedule: "Every day at 08:00",
    dailyAt: "08:00",
    scope: "site",
    run: dailySummary,
  },
  {
    key: "system.request-log",
    name: "Save Traffic Logs (every request) and remove old ones",
    schedule: "Every minute",
    everyMs: 60_000,
    scope: "global",
    run: async () => {
      const { ingestRequestLogs } = await import("@/lib/request-log/store");
      return ingestRequestLogs();
    },
  },
  {
    key: "store.expire-digital-products",
    name: "Set digital products past their expiry date to Draft",
    schedule: "Every hour",
    everyMs: 60 * 60_000,
    scope: "site",
    run: async () => {
      const { unpublishExpiredProducts } = await import("@/lib/store/products");
      const count = await unpublishExpiredProducts();
      if (count) logger.info("Expired digital products set to draft", { count });
      return `${count} expired product(s) set to draft`;
    },
  },
];

async function nextRun(task: CronTask, after: Date): Promise<Date> {
  if (task.everyMs) return new Date(after.getTime() + task.everyMs);
  const timeZone = (await getSite())?.timezone ?? "UTC";
  const today = dayIn(after, timeZone);
  const at = zonedTime(today, task.dailyAt ?? "08:00", timeZone);
  return at > after ? at : zonedTime(addDays(today, 1), task.dailyAt ?? "08:00", timeZone);
}

/** Runs one task for the active context (website-scoped or global). */
export async function runTask(task: CronTask, force = false): Promise<{ ok: boolean; message: string }> {
  await connectDb();
  const ctx = getWebsiteContext() ?? (await resolveWebsiteContext());
  const scopeFilter = ctx
    ? { key: task.key, website_id: new Types.ObjectId(ctx.websiteId) }
    : { key: task.key, website_id: null };

  const now = new Date();
  const state = await CronState.findOneAndUpdate(
    {
      ...scopeFilter,
      $and: [
        { $or: [{ running_since: null }, { running_since: { $lt: new Date(now.getTime() - 30 * 60_000) } }] },
        ...(force ? [] : [{ next_run_at: { $lte: now } }]),
      ],
    },
    { $set: { running_since: now } },
    { returnDocument: "after" },
  ).setOptions({ skipWebsiteScope: true });
  if (!state) return { ok: false, message: "This task is running already." };
  const started = Date.now();
  let ok = true;
  let message = "";
  try {
    message = await task.run();
    logger.info(`Cron "${task.name}" (${task.key}) completed in ${Date.now() - started}ms: ${message}`, {
      key: task.key,
      durationMs: Date.now() - started,
    });
  } catch (error) {
    ok = false;
    message = (error as Error).message || "Failed";
    logger.error(`Scheduled task "${task.name}" failed`, error);
  }
  await CronState.updateOne(
    scopeFilter,
    {
      $set: {
        running_since: null,
        last_run_at: now,
        last_status: ok ? "ok" : "failed",
        last_message: message.slice(0, 500),
        last_duration_ms: Date.now() - started,
        next_run_at: await nextRun(task, new Date()),
      },
      $inc: { runs: 1 },
    },
  ).setOptions({ skipWebsiteScope: true });
  return { ok, message };
}

/** Called by the scheduler: plans & runs global tasks and per-website tasks across all active websites. */
export async function runDueTasks(): Promise<void> {
  await connectDb();
  const now = new Date();

  const [websites, existingStates] = await Promise.all([
    Website.find({ status: { $ne: "suspended" } }).lean(),
    CronState.find({}).select("key website_id next_run_at").setOptions({ skipWebsiteScope: true }).lean(),
  ]);
  const adminStates = await resolveWebsitesAdminState(websites);
  const stateMap = new Map<string, { next_run_at?: Date | null }>();
  for (const s of existingStates) {
    const wid = (s as unknown as { website_id?: unknown }).website_id;
    stateMap.set(`${s.key}:${wid ? String(wid) : "global"}`, s);
  }

  for (const task of CRON_TASKS) {
    if (task.scope === "global") {
      await runWithoutWebsiteScope(async () => {
        const state = stateMap.get(`${task.key}:global`);
        if (!state) {
          const filter = { key: task.key, website_id: null };
          await CronState.updateOne(filter, { $setOnInsert: { ...filter, next_run_at: await nextRun(task, now) } }, { upsert: true }).setOptions({ skipWebsiteScope: true });
          return;
        }
        if (state.next_run_at && state.next_run_at <= now) await runTask(task);
      });
      continue;
    }

    const isStoreTask = task.key.startsWith("store.");
    for (const site of websites) {
      if (isStoreTask && site.type !== "ecommerce") continue;
      const adminActive = adminStates.get(String(site._id))?.adminActive ?? false;
      if (!adminActive) continue;
      const siteId = String(site._id);
      const state = stateMap.get(`${task.key}:${siteId}`);
      const ctx = toWebsiteContext(site, adminActive);
      if (!state) {
        await runWithWebsite(ctx, async () => {
          await CronState.updateOne(
            { key: task.key, website_id: new Types.ObjectId(siteId) },
            { $setOnInsert: { key: task.key, next_run_at: await nextRun(task, now) } },
            { upsert: true },
          );
        });
        continue;
      }
      if (state.next_run_at && state.next_run_at <= now) {
        await runWithWebsite(ctx, () => runTask(task));
      }
    }
  }
}
