import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/config/env";

/**
 * A short-lived, signed cookie that carries a half-finished sign-in between two screens:
 * "admin_code" (an email code was sent) and "admin_2fa" (password or code was right, the
 * authenticator code is still needed). Nothing secret is inside, only who and where to go.
 */
export interface Challenge {
  /** Admin id (2FA) or email address (email code). */
  who: string;
  remember: boolean;
  next: string;
  /** How the first step was passed: "password" or "code". */
  method: string;
  expires: number;
}

const sign = (payload: string) => createHmac("sha256", getEnv().JWT_SECRET).update(payload).digest("base64url");

export async function setChallenge(name: "admin_code" | "admin_2fa", value: Omit<Challenge, "expires">, minutes = 10) {
  const payload = Buffer.from(JSON.stringify({ ...value, expires: Date.now() + minutes * 60000 })).toString("base64url");
  (await cookies()).set(name, `${payload}.${sign(`${name}:${payload}`)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: getEnv().APP_URL.startsWith("https://"),
    path: "/admin",
    maxAge: minutes * 60,
  });
}

export async function readChallenge(name: "admin_code" | "admin_2fa"): Promise<Challenge | null> {
  const raw = (await cookies()).get(name)?.value ?? "";
  const [payload, signature] = raw.split(".");
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(`${name}:${payload}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const value = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as Challenge;
    return value.expires > Date.now() ? value : null;
  } catch {
    return null;
  }
}

export async function clearChallenge(name: "admin_code" | "admin_2fa") {
  (await cookies()).delete({ name, path: "/admin" });
}

/** The "Remember this device" cookie, one per browser. */
export const DEVICE_COOKIE = "admin_device";
