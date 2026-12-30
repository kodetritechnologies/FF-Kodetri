"use server";

import { createHash } from "crypto";
import { redirect } from "next/navigation";
import { z } from "zod";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { getRequestMeta } from "@/lib/http/request-meta";
import { decryptSecret } from "@/lib/security/crypto";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { sendPlatformMail } from "@/lib/platform/mail";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { Admin } from "@/models/Admin";
import { LoginLog } from "@/models/LoginLog";
import { clearChallenge, readChallenge, setChallenge } from "./challenge";
import { afterFirstStep, finishLogin, rememberDevice, safeNext } from "./finish";
import {
  getAuthOtpCode,
  hashOtp,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_SECONDS,
  OTP_TTL_MINUTES,
  verifyOtpHash,
} from "./otp";
import { totpStep } from "./totp";

const LOCK_MS = 15 * 60 * 1000;
const SENT = "If an account exists for that email, your 6-digit OTP is ready.";

async function tooMany(scope: string, identifier: string, max: number): Promise<string | null> {
  const limit = await checkRateLimit({ scope, identifier, max, windowMs: 10 * 60 * 1000, banMs: LOCK_MS });
  if (limit.allowed) return null;
  const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
  return `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;
}

/** Issues a fresh login OTP for the admin and dispatches it via Super Admin SMTP. */
async function issueAdminOtp(adminId: string, force = false): Promise<boolean> {
  const admin = await Admin.findById(adminId).select(
    "+login_code_sent_at +login_code_hash email first_name",
  );
  if (!admin) return false;
  if (
    !force &&
    admin.login_code_hash &&
    admin.login_code_sent_at &&
    Date.now() - admin.login_code_sent_at.getTime() < OTP_RESEND_SECONDS * 1000
  ) {
    return false;
  }
  const code = getAuthOtpCode();
  admin.set({
    login_code_hash: hashOtp("admin-login", adminId, code),
    login_code_expires_at: new Date(Date.now() + OTP_TTL_MINUTES * 60000),
    login_code_sent_at: new Date(),
    login_code_attempts: 0,
  });
  await admin.save();

  const ctx = await resolveWebsiteContext().catch(() => null);
  const siteName = ctx?.name || "Admin Panel";
  await sendPlatformMail({
    source: "Admin login OTP",
    to: admin.email,
    subject: `${code} is your Admin sign-in OTP`,
    text: `Hello ${admin.first_name || "Admin"},\n\nYour 6-digit Admin sign-in OTP for ${siteName} is: ${code}\n\nIt expires in ${OTP_TTL_MINUTES} minutes. If you did not request this, you can safely ignore this email.`,
    template: {
      type: "admin_login_otp",
      vars: {
        name: admin.first_name || "Admin",
        email: admin.email,
        code,
        minutes: String(OTP_TTL_MINUTES),
        site_name: siteName,
      },
    },
  }).catch(() => false);
  return true;
}

/** Passwordless Admin OTP login, step 1: submit email address. */
export async function requestLoginCodeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = z.email("Enter a valid email address").safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { fieldErrors: { email: "Enter a valid email address" } };
  const email = parsed.data.toLowerCase();
  const meta = await getRequestMeta();
  const blocked = (await tooMany("admin-code-ip", meta.ip, 10)) ?? (await tooMany("admin-code-email", email, 5));
  if (blocked) return { error: blocked };
  await connectDb();
  const ctx = await resolveWebsiteContext();
  if (!ctx || ctx.status === "suspended" || !ctx.adminActive) {
    return { error: "This website is currently suspended or unavailable." };
  }
  const admin = await Admin.findOne({ email }).lean();
  const usable = admin && admin.status === "active" && !(admin.locked_until && admin.locked_until.getTime() > Date.now());
  if (usable) await issueAdminOtp(String(admin._id), true);
  // The same next screen whether or not the account exists, so the form does not reveal emails.
  await setChallenge(
    "admin_code",
    { who: email, remember: formData.get("remember") === "on", next: safeNext(formData.get("next")), method: "code" },
    15,
  );
  redirect("/admin/login/code/verify");
}

/** Passwordless Admin OTP login, step 2: verify the 6-digit OTP. */
export async function verifyLoginCodeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const challenge = await readChallenge("admin_code");
  if (!challenge) return { error: "Session expired, please login again." };
  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { error: "Please enter the full 6-digit OTP." };
  const meta = await getRequestMeta();
  const blocked = await tooMany("admin-code-verify", meta.ip, 20);
  if (blocked) return { error: blocked };
  await connectDb();
  const ctx = await resolveWebsiteContext();
  if (!ctx || ctx.status === "suspended" || !ctx.adminActive) {
    return { error: "This website is currently suspended or unavailable." };
  }
  const admin = await Admin.findOne({ email: challenge.who }).select(
    "+login_code_hash +login_code_expires_at +login_code_attempts",
  );
  const wrong = async (reason: string, message: string): Promise<FormState> => {
    await new LoginLog({
      admin: admin?._id ?? null,
      email: challenge.who,
      success: false,
      reason,
      ip: meta.ip,
      user_agent: meta.userAgent,
    }).save();
    return { error: message };
  };
  if (!admin || admin.status !== "active" || !admin.login_code_hash) return wrong("bad_code", "Invalid OTP. Please request a new one.");
  if (admin.locked_until && admin.locked_until.getTime() > Date.now()) {
    const minutes = Math.max(1, Math.ceil((admin.locked_until.getTime() - Date.now()) / 60000));
    return wrong("locked", `Too many incorrect attempts. Try again in ${minutes} minute(s).`);
  }
  // Expired codes are refused before they are compared, so a late guess costs nothing.
  if (!admin.login_code_expires_at || admin.login_code_expires_at.getTime() < Date.now())
    return wrong("code_expired", "OTP expired. Please request a new one.");
  if (!verifyOtpHash(admin.login_code_hash, "admin-login", String(admin._id), code)) {
    const tries = (admin.login_code_attempts ?? 0) + 1;
    if (tries >= OTP_MAX_ATTEMPTS) {
      admin.set({ login_code_hash: "", login_code_attempts: 0 });
      await admin.save();
      return wrong("bad_code", "Too many incorrect attempts. Please request a new OTP.");
    }
    admin.set({ login_code_attempts: tries });
    await admin.save();
    return wrong("bad_code", `Invalid OTP. ${OTP_MAX_ATTEMPTS - tries} attempt(s) remaining.`);
  }
  admin.set({
    login_code_hash: "",
    login_code_expires_at: null,
    login_code_attempts: 0,
    email_verified_at: admin.email_verified_at ?? new Date(),
  });
  await admin.save();
  await clearChallenge("admin_code");
  return afterFirstStep(admin, meta, challenge.remember, challenge.next, "code");
}

/** "Resend": issues a fresh OTP, at most once per cooldown window. */
export async function resendLoginCodeAction(): Promise<{ ok: boolean; message: string }> {
  const challenge = await readChallenge("admin_code");
  if (!challenge) return { ok: false, message: "Session expired, please login again." };
  const meta = await getRequestMeta();
  const blocked = (await tooMany("admin-code-ip", meta.ip, 10)) ?? (await tooMany("admin-code-email", challenge.who, 5));
  if (blocked) return { ok: false, message: blocked };
  await connectDb();
  const ctx = await resolveWebsiteContext();
  if (!ctx || ctx.status === "suspended" || !ctx.adminActive) {
    return { ok: false, message: "This website is currently suspended or unavailable." };
  }
  const admin = await Admin.findOne({ email: challenge.who }).lean();
  if (admin && admin.status === "active" && !(admin.locked_until && admin.locked_until.getTime() > Date.now())) {
    const sent = await issueAdminOtp(String(admin._id), false);
    if (!sent) return { ok: false, message: "Please wait a minute before asking for a new OTP." };
  }
  await setChallenge("admin_code", { ...challenge }, 15);
  return { ok: true, message: SENT };
}

/** The authenticator step: a 6-digit code from the app, or one of the backup codes. */
export async function verifyTwoFactorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const challenge = await readChallenge("admin_2fa");
  if (!challenge) return { error: "Verification session expired. Please sign in again." };
  const meta = await getRequestMeta();
  const blocked = await tooMany("admin-2fa", meta.ip, 20);
  if (blocked) return { error: blocked };
  await connectDb();
  const admin = await Admin.findById(challenge.who).select(
    "+two_factor_secret +two_factor_backup_hashes +two_factor_attempts +two_factor_last_step",
  );
  if (!admin || admin.status !== "active" || !admin.two_factor_enabled)
    return { error: "Two-factor authentication is not enabled for this account." };
  if (admin.locked_until && admin.locked_until.getTime() > Date.now())
    return { error: "This account is locked for a few minutes after too many failed attempts." };
  const typed = String(formData.get("code") ?? "").trim();
  let ok = false;
  let usedBackup = false;
  if (/^\d{6}$/.test(typed.replace(/\s/g, ""))) {
    const step = totpStep(decryptSecret(admin.two_factor_secret ?? ""), typed);
    // A code that was already used (seen by someone else, for example) is refused.
    ok = step !== null && step > (admin.two_factor_last_step ?? 0);
    if (ok) admin.set("two_factor_last_step", step);
  } else {
    const hash = createHash("sha256")
      .update(typed.toLowerCase().replace(/[^a-z0-9]/g, ""))
      .digest("hex");
    const index = (admin.two_factor_backup_hashes ?? []).indexOf(hash);
    if (index >= 0) {
      ok = true;
      usedBackup = true;
      // Each backup code works once.
      admin.set(
        "two_factor_backup_hashes",
        (admin.two_factor_backup_hashes ?? []).filter((_, at) => at !== index),
      );
    }
  }
  if (!ok) {
    const tries = (admin.two_factor_attempts ?? 0) + 1;
    const lock = tries >= OTP_MAX_ATTEMPTS;
    admin.set({ two_factor_attempts: lock ? 0 : tries, ...(lock ? { locked_until: new Date(Date.now() + LOCK_MS) } : {}) });
    await admin.save();
    await new LoginLog({
      admin: admin._id,
      email: admin.email,
      success: false,
      reason: "2fa_failed",
      ip: meta.ip,
      user_agent: meta.userAgent,
    }).save();
    if (lock) return { error: "Too many incorrect codes. Your account has been locked for 15 minutes." };
    return { error: `Invalid verification code. ${OTP_MAX_ATTEMPTS - tries} attempt(s) remaining.` };
  }
  await admin.save();
  await clearChallenge("admin_2fa");
  if (formData.get("trust") === "on") await rememberDevice(String(admin._id), meta.userAgent);
  return finishLogin(
    admin,
    meta,
    challenge.remember,
    challenge.next,
    usedBackup ? "2fa_backup_code" : challenge.method === "code" ? "email_code+2fa" : "2fa",
  );
}
