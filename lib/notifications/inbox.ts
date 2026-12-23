import "server-only";
import { Types } from "mongoose";
import type { CurrentAdmin } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can, type PermissionKey } from "@/lib/permissions";
import { AdminNotification } from "@/models/AdminNotification";

export interface BellEntry {
  id: string;
  title: string;
  text: string;
  link: string;
  icon: string;
  read: boolean;
  /** ISO time. */
  at: string;
}

/** Adds a message to the header bell of every admin who may see its module. */
export async function addToBell(input: { event: string; title: string; text: string; link: string; icon: string; module: string }) {
  await connectDb();
  await new AdminNotification({ ...input, title: input.title.slice(0, 200), text: input.text.slice(0, 500) }).save();
}

/** Modules this admin may view, as a filter: full-access admins see everything. */
async function visibleFilter(admin: CurrentAdmin) {
  if (admin.access.fullAccess) return {};
  const modules = (await AdminNotification.distinct("module")).filter((module) => can(admin.access, module as PermissionKey, "view"));
  return { module: { $in: modules } };
}

/** The bell: unread count and the newest entries for this admin. */
export async function bellFor(admin: CurrentAdmin, limit = 8): Promise<{ unread: number; items: BellEntry[] }> {
  await connectDb();
  const me = new Types.ObjectId(admin.id);
  const filter = await visibleFilter(admin);
  const [unread, rows] = await Promise.all([
    AdminNotification.countDocuments({ ...filter, read_by: { $ne: me } }),
    AdminNotification.find(filter).sort({ created_at: -1 }).limit(limit).lean(),
  ]);
  return { unread, items: rows.map((row) => toEntry(row, admin.id)) };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean AdminNotification
export function toEntry(row: any, adminId: string): BellEntry {
  return {
    id: String(row._id),
    title: row.title,
    text: row.text,
    link: row.link,
    icon: row.icon,
    read: (row.read_by ?? []).some((id: unknown) => String(id) === adminId),
    at: new Date(row.created_at).toISOString(),
  };
}

/** One page of the Notifications screen. */
export async function notificationPage(admin: CurrentAdmin, page: number, onlyUnread: boolean) {
  await connectDb();
  const me = new Types.ObjectId(admin.id);
  const filter = { ...(await visibleFilter(admin)), ...(onlyUnread ? { read_by: { $ne: me } } : {}) };
  const limit = 25;
  const total = await AdminNotification.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  const current = Math.min(Math.max(1, page), pages);
  const rows = await AdminNotification.find(filter).sort({ created_at: -1 }).skip((current - 1) * limit).limit(limit).lean();
  return { items: rows.map((row) => toEntry(row, admin.id)), total, page: current, pages };
}

/** Marks entries read for this admin only; others still see them as new. */
export async function markRead(admin: CurrentAdmin, ids: string[] | "all") {
  await connectDb();
  const filter = ids === "all" ? await visibleFilter(admin) : { _id: { $in: ids.filter((id) => /^[0-9a-f]{24}$/.test(id)) }, ...(await visibleFilter(admin)) };
  await AdminNotification.updateMany(filter, { $addToSet: { read_by: new Types.ObjectId(admin.id) } });
}
