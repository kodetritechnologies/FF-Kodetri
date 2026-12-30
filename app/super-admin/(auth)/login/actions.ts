"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { clearChallenge, readChallenge, setChallenge } from "@/lib/auth/challenge";
import {
  getAuthOtpCode,
  hashOtp,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_SECONDS,
  OTP_TTL_MINUTES,
  verifyOtpHash,
} from "@/lib/auth/otp";
import { hashPassword, passwordSchema } from "@/lib/auth/password";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { getRequestMeta } from "@/lib/http/request-meta";
import { createPlatformSession, destroyPlatformSession } from "@/lib/platform/auth";
import { sendPlatformMail } from "@/lib/platform/mail";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { SuperAdmin } from "@/models/SuperAdmin";

const LOCK_MS = 15 * 60 * 1000;
const SENT = "If a Super Admin account exists for that email, your 6-digit OTP is ready.";

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

function safeSuperNext(value: unknown): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/super-admin") && !next.startsWith("//") && !next.includes("\\")
    ? next
    : "/super-admin";
}

async function tooMany(scope: string, identifier: string, max: number): Promise<string | null> {
  const limit = await checkRateLimit({ scope, identifier, max, windowMs: 10 * 60 * 1000, banMs: LOCK_MS });
  if (limit.allowed) return null;
  const mins = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
  return `Too many attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.`;
}

async function issueSuperAdminOtp(superAdminId: string, force = false): Promise<boolean> {
  const user = await SuperAdmin.findById(superAdminId).select(
    "+login_code_sent_at +login_code_hash email name",
  );
  if (!user) return false;
  if (
    !force &&
    user.login_code_hash &&
    user.login_code_sent_at &&
    Date.now() - user.login_code_sent_at.getTime() < OTP_RESEND_SECONDS * 1000
  ) {
    return false;
  }
  const code = getAuthOtpCode();
  user.set({
    login_code_hash: hashOtp("super-admin-login", superAdminId, code),
    login_code_expires_at: new Date(Date.now() + OTP_TTL_MINUTES * 60000),
    login_code_sent_at: new Date(),
    login_code_attempts: 0,
  });
  await user.save();

  await sendPlatformMail({
    source: "Super Admin login OTP",
    to: user.email,
    subject: `${code} is your Super Admin sign-in OTP`,
    text: `Hello ${user.name || "Super Admin"},\n\nYour 6-digit Super Admin sign-in OTP is: ${code}\n\nIt expires in ${OTP_TTL_MINUTES} minutes. Never share this code with anyone.`,
    template: {
      type: "super_admin_login_otp",
      vars: {
        name: user.name || "Super Admin",
        email: user.email,
        code,
        minutes: String(OTP_TTL_MINUTES),
      },
    },
  }).catch(() => false);
  return true;
}

/** Passwordless Super Admin OTP login, step 1: submit email address. */
export async function requestSuperAdminLoginOtpAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = z.email("Enter a valid email address").safeParse(String(formData.get("email") ?? "").trim());
  if (!parsed.success) return { fieldErrors: { email: "Enter a valid email address" } };
  const email = parsed.data.toLowerCase();
  const meta = await getRequestMeta();
  const blocked =
    (await tooMany("super-admin-code-ip", meta.ip, 10)) ??
    (await tooMany("super-admin-code-email", email, 5));
  if (blocked) return { error: blocked };

  await connectDb();
  const user = await SuperAdmin.findOne({ email }).lean();
  const usable =
    user &&
    user.status === "active" &&
    !(user.locked_until && user.locked_until.getTime() > Date.now());
  if (usable) {
    await issueSuperAdminOtp(String(user._id), true);
  }

  await setChallenge(
    "super_admin_code",
    {
      who: email,
      remember: formData.get("remember") === "on",
      next: safeSuperNext(formData.get("next")),
      method: "code",
    },
    15,
  );
  redirect("/super-admin/login/verify");
}

/** Passwordless Super Admin OTP login, step 2: verify the 6-digit OTP. */
export async function verifySuperAdminLoginOtpAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const challenge = await readChallenge("super_admin_code");
  if (!challenge) return { error: "Session expired, please sign in again." };

  const code = String(formData.get("code") ?? "").replace(/\D/g, "");
  if (code.length !== 6) return { error: "Please enter the full 6-digit OTP." };

  const meta = await getRequestMeta();
  const blocked = await tooMany("super-admin-code-verify", meta.ip, 20);
  if (blocked) return { error: blocked };

  await connectDb();
  const user = await SuperAdmin.findOne({ email: challenge.who }).select(
    "+login_code_hash +login_code_expires_at +login_code_attempts",
  );
  if (!user || user.status !== "active" || !user.login_code_hash) {
    return { error: "Invalid OTP. Please request a new one." };
  }
  if (user.locked_until && user.locked_until.getTime() > Date.now()) {
    const mins = Math.max(1, Math.ceil((user.locked_until.getTime() - Date.now()) / 60000));
    return { error: `Account locked for ${mins} minute(s) after too many failed attempts.` };
  }
  if (!user.login_code_expires_at || user.login_code_expires_at.getTime() < Date.now()) {
    return { error: "OTP expired. Please request a new one." };
  }
  if (!verifyOtpHash(user.login_code_hash, "super-admin-login", String(user._id), code)) {
    const tries = (user.login_code_attempts ?? 0) + 1;
    if (tries >= OTP_MAX_ATTEMPTS) {
      user.set({ login_code_hash: "", login_code_attempts: 0 });
      await user.save();
      return { error: "Too many incorrect attempts. Please request a new OTP." };
    }
    user.set({ login_code_attempts: tries });
    await user.save();
    return { error: `Invalid OTP. ${OTP_MAX_ATTEMPTS - tries} attempt(s) remaining.` };
  }

  user.set({
    login_code_hash: "",
    login_code_expires_at: null,
    login_code_attempts: 0,
    login_attempts: 0,
    locked_until: null,
    last_login_at: new Date(),
  });
  await user.save();
  await clearChallenge("super_admin_code");
  await createPlatformSession("super_admin", String(user._id), meta, challenge.remember);

  redirect(safeSuperNext(challenge.next));
}

export async function resendSuperAdminLoginOtpAction(): Promise<{ ok: boolean; message: string }> {
  const challenge = await readChallenge("super_admin_code");
  if (!challenge) return { ok: false, message: "Session expired, please sign in again." };
  const meta = await getRequestMeta();
  const blocked =
    (await tooMany("super-admin-code-ip", meta.ip, 10)) ??
    (await tooMany("super-admin-code-email", challenge.who, 5));
  if (blocked) return { ok: false, message: blocked };

  await connectDb();
  const user = await SuperAdmin.findOne({ email: challenge.who }).lean();
  if (
    user &&
    user.status === "active" &&
    !(user.locked_until && user.locked_until.getTime() > Date.now())
  ) {
    const sent = await issueSuperAdminOtp(String(user._id), false);
    if (!sent) return { ok: false, message: "Please wait a minute before requesting a new OTP." };
  }
  await setChallenge("super_admin_code", { ...challenge }, 15);
  return { ok: true, message: SENT };
}

const setupSchema = z
  .object({
    name: z.string().trim().min(1, "Enter your name").max(120),
    email: z.email("Enter a valid email address"),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

/** One-time creation of the first Super Admin when none exists in MongoDB. */
export async function superAdminSetupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = setupSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  await connectDb();
  if ((await SuperAdmin.countDocuments({})) > 0) {
    return { error: "Super Admin already exists. Sign in below." };
  }

  const meta = await getRequestMeta();
  const passwordHash = await bcrypt.hash(parsed.data.password, getEnv().BCRYPT_ROUNDS);
  const created = await new SuperAdmin({
    name: parsed.data.name,
    email: parsed.data.email.toLowerCase().trim(),
    password_hash: passwordHash,
    status: "active",
    is_primary: true,
    last_login_at: new Date(),
  }).save();

  await createPlatformSession("super_admin", String(created._id), meta, false);
  redirect("/super-admin");
}

export async function superAdminLogoutAction(): Promise<void> {
  await destroyPlatformSession("super_admin");
  redirect("/super-admin/login");
}

export async function hashSuperAdminPassword(password: string): Promise<string> {
  return hashPassword(password);
}
