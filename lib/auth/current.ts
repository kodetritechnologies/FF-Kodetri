import { cache } from "react";
import { redirect } from "next/navigation";
import { connectDb } from "@/lib/db";
import { can, type Action, type PermissionKey, type RoleAccess } from "@/lib/permissions";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { Admin } from "@/models/Admin";
import { Role } from "@/models/Role";
import { Session } from "@/models/Session";
import { readSessionToken } from "./session";
import { hashToken } from "./tokens";

export interface CurrentAdmin {
  id: string;
  adminDirId: string;
  websiteId: string;
  email: string;
  firstName: string;
  lastName: string;
  name: string;
  phone: string;
  avatar: string;
  isPrimary: boolean;
  roleId: string;
  roleName: string;
  access: RoleAccess;
  sessionHash: string;
  isImpersonated: boolean;
  impersonatedBy: string;
}

const TOUCH_INTERVAL_MS = 5 * 60 * 1000;

/**
 * The signed-in website admin for this request, or null.
 * Scoped strictly to the active website resolved from the request Host.
 */
export const getCurrentAdmin = cache(async (): Promise<CurrentAdmin | null> => {
  const ctx = await resolveWebsiteContext();
  if (!ctx || ctx.status === "suspended" || !ctx.adminActive) return null;

  const token = await readSessionToken();
  if (!token) return null;

  await connectDb();
  const sessionHash = hashToken(token);
  const session = await Session.findOne({ token_hash: sessionHash }).lean();
  if (!session || session.expires_at.getTime() <= Date.now()) return null;

  const admin = await Admin.findById(session.admin).lean();
  if (!admin || admin.status !== "active") return null;

  const role = await Role.findById(admin.role).lean();
  if (!role) return null;

  if (Date.now() - new Date(session.last_used_at).getTime() > TOUCH_INTERVAL_MS) {
    Session.updateOne({ _id: session._id }, { $set: { last_used_at: new Date() } }).catch(() => {});
  }

  const permissions = (role.permissions ?? {}) as unknown as RoleAccess["permissions"];

  return {
    id: String(admin._id),
    adminDirId: ctx.adminId || String(admin._id),
    websiteId: ctx.websiteId,
    email: admin.email,
    firstName: admin.first_name,
    lastName: admin.last_name,
    name: `${admin.first_name} ${admin.last_name}`.trim(),
    phone: admin.phone,
    avatar: admin.avatar ?? "",
    isPrimary: admin.is_primary,
    roleId: String(role._id),
    roleName: role.name,
    access: { fullAccess: role.full_access, permissions },
    sessionHash,
    isImpersonated: Boolean(session.is_impersonated),
    impersonatedBy: session.is_impersonated ? (session.impersonated_by ?? "") : "",
  };
});

/** For pages: sends the visitor to the login page when not signed in or site suspended. */
export async function requireAdmin(): Promise<CurrentAdmin> {
  const ctx = await resolveWebsiteContext();
  if (!ctx) redirect("/admin/login");
  if (ctx.status === "suspended" || !ctx.adminActive) redirect("/admin/login?suspended=1");
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  return admin;
}

/** For pages: signed in and allowed, otherwise back to the dashboard with a notice. */
export async function requirePermission(module: PermissionKey, action: Action): Promise<CurrentAdmin> {
  const admin = await requireAdmin();
  if (!can(admin.access, module, action)) redirect("/admin?denied=1");
  return admin;
}

/** For Server Actions: returns the admin if allowed, otherwise null. */
export async function authorize(module: PermissionKey, action: Action): Promise<CurrentAdmin | null> {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, module, action)) return null;
  return admin;
}
