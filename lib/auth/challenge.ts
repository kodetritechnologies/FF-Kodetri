import { createHmac, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";
import { getEnv } from "@/lib/config/env";

/**
 * A short-lived, signed cookie that carries a half-finished auth step between screens:
 * "admin_code", "admin_2fa", "super_admin_code", "admin_reg_otp", or "admin_reg_verified".
 */
export type ChallengeName =
  | "admin_code"
  | "admin_2fa"
  | "super_admin_code"
  | "admin_reg_otp"
  | "admin_reg_verified";

export interface Challenge {
  /** Admin id (2FA) or email address (login/register OTP). */
  who: string;
  remember: boolean;
  next: string;
  /** How the first step was passed or extra bound metadata. */
  method: string;
  expires: number;
}

function cookiePathFor(name: ChallengeName): string {
  if (name === "super_admin_code") return "/super-admin";
  return "/admin";
}

const sign = (payload: string) => createHmac("sha256", getEnv().JWT_SECRET).update(payload).digest("base64url");

export async function setChallenge(name: ChallengeName, value: Omit<Challenge, "expires">, minutes = 10) {
  const payload = Buffer.from(JSON.stringify({ ...value, expires: Date.now() + minutes * 60000 })).toString("base64url");
  (await cookies()).set(name, `${payload}.${sign(`${name}:${payload}`)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: getEnv().APP_URL.startsWith("https://"),
    path: cookiePathFor(name),
    maxAge: minutes * 60,
  });
}

export async function readChallenge(name: ChallengeName): Promise<Challenge | null> {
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

export async function clearChallenge(name: ChallengeName) {
  (await cookies()).delete({ name, path: cookiePathFor(name) });
}

/** The "Remember this device" cookie, one per browser. */
export const DEVICE_COOKIE = "admin_device";
