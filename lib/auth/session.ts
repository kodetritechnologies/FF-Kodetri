import { cookies } from "next/headers";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { Session } from "@/models/Session";
import { hashToken, newToken } from "./tokens";

export const SESSION_COOKIE = "admin_session";

const DAY_MS = 24 * 60 * 60 * 1000;
const REMEMBER_DAYS = 30;

export async function createSession(
  adminId: string,
  meta: { ip: string; userAgent: string; isImpersonated?: boolean; impersonatedBy?: string },
  remember: boolean,
): Promise<void> {
  await connectDb();
  const token = newToken();
  const lifetimeMs = (remember ? REMEMBER_DAYS : 1) * DAY_MS;

  await new Session({
    admin: adminId,
    token_hash: hashToken(token),
    ip: meta.ip,
    user_agent: meta.userAgent,
    is_impersonated: Boolean(meta.isImpersonated),
    impersonated_by: meta.isImpersonated ? (meta.impersonatedBy ?? "") : "",
    expires_at: new Date(Date.now() + lifetimeMs),
  }).save();

  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: getEnv().APP_URL.startsWith("https://"),
    path: "/",
    // Without "remember me" the cookie ends with the browser session.
    ...(remember ? { maxAge: REMEMBER_DAYS * 24 * 60 * 60 } : {}),
  });
}

export async function readSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value || null;
}

/** Signs the current browser out. */
export async function destroyCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  store.delete(SESSION_COOKIE);
  if (!token) return;
  await connectDb();
  await Session.deleteOne({ token_hash: hashToken(token) });
}

/** Signs an admin out everywhere, optionally keeping one session (the current one). */
export async function revokeAllSessions(adminId: string, exceptTokenHash?: string): Promise<void> {
  await connectDb();
  await Session.deleteMany({
    admin: adminId,
    ...(exceptTokenHash ? { token_hash: { $ne: exceptTokenHash } } : {}),
  });
}
