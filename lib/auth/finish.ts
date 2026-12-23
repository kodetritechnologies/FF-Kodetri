import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { Admin } from "@/models/Admin";
import { LoginLog } from "@/models/LoginLog";
import { DEVICE_COOKIE, setChallenge } from "./challenge";
import { createSession } from "./session";
import { hashToken, newToken } from "./tokens";

export const TRUST_DAYS = 30;

/** Only allow redirects back into the admin panel. */
export function safeNext(value: unknown): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/admin") && !next.startsWith("//") && !next.includes("\\") ? next : "/admin";
}

/** Is this browser remembered by the admin (2FA skipped for 30 days)? */
async function trustedDevice(adminId: string): Promise<boolean> {
  const token = (await cookies()).get(DEVICE_COOKIE)?.value;
  if (!token) return false;
  const admin = await Admin.findById(adminId).select("+trusted_devices").lean();
  const hash = hashToken(token);
  return Boolean(admin?.trusted_devices?.some((device) => device.token_hash === hash && device.expires_at && new Date(device.expires_at) > new Date()));
}

/** Remembers this browser for 30 days, keeping the 5 newest remembered browsers. */
export async function rememberDevice(adminId: string, userAgent: string) {
  const token = newToken();
  const admin = await Admin.findById(adminId).select("+trusted_devices");
  if (!admin) return;
  const now = new Date();
  const devices = (admin.trusted_devices ?? [])
    .filter((device) => device.expires_at && device.expires_at > now)
    .slice(-4)
    .map((device) => ({ token_hash: device.token_hash, expires_at: device.expires_at, user_agent: device.user_agent }));
  devices.push({ token_hash: hashToken(token), expires_at: new Date(Date.now() + TRUST_DAYS * 86400000), user_agent: userAgent.slice(0, 200) });
  admin.set("trusted_devices", devices);
  await admin.save();
  (await cookies()).set(DEVICE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: getEnv().APP_URL.startsWith("https://"),
    path: "/admin",
    maxAge: TRUST_DAYS * 86400,
  });
}

/** Signs the admin in: resets the counters, makes the session, writes the login log. */
export async function finishLogin(admin: { _id: unknown; email: string }, meta: { ip: string; userAgent: string }, remember: boolean, next: string, reason = ""): Promise<never> {
  await connectDb();
  await Admin.updateOne({ _id: admin._id }, { $set: { login_attempts: 0, locked_until: null, two_factor_attempts: 0, last_login_at: new Date() } });
  await createSession(String(admin._id), meta, remember);
  await new LoginLog({ admin: admin._id, email: admin.email, success: true, reason, ip: meta.ip, user_agent: meta.userAgent }).save();
  redirect(safeNext(next));
}

/**
 * After the first step (password or email code): straight in, or on to the authenticator
 * code when two-factor authentication is on and this browser is not remembered.
 */
export async function afterFirstStep(
  admin: { _id: unknown; email: string; two_factor_enabled?: boolean | null },
  meta: { ip: string; userAgent: string },
  remember: boolean,
  next: string,
  method: "password" | "code",
): Promise<never> {
  if (admin.two_factor_enabled && !(await trustedDevice(String(admin._id)))) {
    await setChallenge("admin_2fa", { who: String(admin._id), remember, next: safeNext(next), method });
    redirect("/admin/login/verify");
  }
  return finishLogin(admin, meta, remember, next, method === "code" ? "email_code" : "");
}
