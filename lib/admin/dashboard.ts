import "server-only";
import { connectDb } from "@/lib/db";
import { ActivityLog } from "@/models/ActivityLog";
import { Blog } from "@/models/Blog";
import { Inquiry } from "@/models/Inquiry";
import { Page } from "@/models/Page";
import { SupportTicket } from "@/models/SupportTicket";
import { Admin } from "@/models/Admin";
import { Language } from "@/models/Language";
import { LoginLog } from "@/models/LoginLog";
import { Role } from "@/models/Role";

export async function getDashboardStats(withActivity: boolean) {
  await connectDb();
  const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [members, invited, roles, languages, failedLogins, activity] = await Promise.all([
    Admin.countDocuments({ status: "active" }),
    Admin.countDocuments({ status: "invited" }),
    Role.countDocuments({}),
    Language.countDocuments({ is_active: true }),
    LoginLog.countDocuments({ kind: { $ne: "customer" as const }, success: false, created_at: { $gte: dayAgo } }),
    withActivity ? ActivityLog.find({}).sort({ created_at: -1 }).limit(8).lean() : [],
  ]);
  return { members, invited, roles, languages, failedLogins, activity };
}

/** Content figures for the dashboard. A figure is null when the admin may not see that module. */
export async function getContentStats(allowed: { pages: boolean; blogs: boolean; inquiries: boolean; tickets: boolean }) {
  await connectDb();
  const live = { deleted_at: null };
  const [pages, blogs, inquiries, newInquiries, tickets, openTickets, latestInquiries] = await Promise.all([
    allowed.pages ? Page.countDocuments(live) : null,
    allowed.blogs ? Blog.countDocuments(live) : null,
    allowed.inquiries ? Inquiry.countDocuments(live) : null,
    allowed.inquiries ? Inquiry.countDocuments({ ...live, status: "new" }) : 0,
    allowed.tickets ? SupportTicket.countDocuments(live) : null,
    allowed.tickets ? SupportTicket.countDocuments({ ...live, status: { $in: ["new", "viewed", "pending"] } }) : 0,
    allowed.inquiries ? Inquiry.find(live).sort({ created_at: -1 }).limit(5).lean() : [],
  ]);
  return { pages, blogs, inquiries, newInquiries, tickets, openTickets, latestInquiries };
}

