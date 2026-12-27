import { createHmac, timingSafeEqual } from "crypto";
import { getEnv } from "@/lib/config/env";

/**
 * Fixed 6-digit OTP active on both local and live environments until an email/SMS
 * gateway is wired up. Replace `getAuthOtpCode()` with a CSPRNG code + delivery hook
 * when moving to live email/SMS OTP dispatch.
 */
export const STATIC_AUTH_OTP = "123456";

export const OTP_TTL_MINUTES = 10;
export const OTP_RESEND_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;

export function getAuthOtpCode(): string {
  const configured = (process.env.AUTH_FIXED_OTP ?? "").trim();
  if (/^\d{6}$/.test(configured)) return configured;
  return STATIC_AUTH_OTP;
}

export function hashOtp(purpose: string, subject: string, code: string): string {
  return createHmac("sha256", getEnv().JWT_SECRET)
    .update(`otp:${purpose}:${subject}:${code}`)
    .digest("hex");
}

export function verifyOtpHash(
  expectedHash: string,
  purpose: string,
  subject: string,
  candidate: string,
): boolean {
  if (!expectedHash || !/^\d{6}$/.test(candidate)) return false;
  const candidateHash = hashOtp(purpose, subject, candidate);
  const a = Buffer.from(expectedHash);
  const b = Buffer.from(candidateHash);
  return a.length === b.length && timingSafeEqual(a, b);
}
