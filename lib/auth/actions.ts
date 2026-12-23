"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { getRequestMeta } from "@/lib/http/request-meta";
import { sendMail } from "@/lib/mail";
import { checkRateLimit, clearRateLimit } from "@/lib/security/rate-limit";
import { getSite, getSiteUrl } from "@/lib/site";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { Admin } from "@/models/Admin";
import { LoginLog } from "@/models/LoginLog";
import { hashPassword, passwordSchema, verifyPassword } from "./password";
import { afterFirstStep } from "./finish";
import { destroyCurrentSession, revokeAllSessions } from "./session";
import { hashToken, newToken } from "./tokens";

const MAX_FAILED_LOGINS = 5;
const LOCK_MS = 15 * 60 * 1000;
const RESET_LINK_MS = 60 * 60 * 1000;

const BAD_LOGIN = "The email or password is not correct.";

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const loginSchema = z.object({
  email: z.email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const email = parsed.data.email.toLowerCase().trim();
  const meta = await getRequestMeta();

  const limit = await checkRateLimit({
    scope: "admin-login",
    identifier: meta.ip,
    max: 10,
    windowMs: 5 * 60 * 1000,
    banMs: LOCK_MS,
  });
  if (!limit.allowed) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return {
      error: `Too many attempts. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`,
    };
  }

  await connectDb();
  const ctx = await resolveWebsiteContext();
  if (!ctx || ctx.status === "suspended" || !ctx.adminActive) {
    return { error: "This website is currently suspended or unavailable." };
  }
  const admin = await Admin.findOne({ email }).select("+password_hash");

  const fail = async (reason: string): Promise<FormState> => {
    await new LoginLog({
      admin: admin?._id ?? null,
      email,
      success: false,
      reason,
      ip: meta.ip,
      user_agent: meta.userAgent,
    }).save();
    // Same message for every failure, so the form does not reveal which emails exist.
    return { error: BAD_LOGIN };
  };

  if (admin?.locked_until && admin.locked_until.getTime() > Date.now()) {
    await verifyPassword(parsed.data.password, undefined);
    await fail("locked");
    return { error: "This account is locked for a few minutes after too many failed attempts." };
  }

  const passwordOk = await verifyPassword(parsed.data.password, admin?.password_hash || undefined);
  if (!admin || !passwordOk) {
    if (admin) {
      const attempts = (admin.login_attempts ?? 0) + 1;
      const lock = attempts >= MAX_FAILED_LOGINS;
      await Admin.updateOne(
        { _id: admin._id },
        {
          $set: {
            login_attempts: lock ? 0 : attempts,
            locked_until: lock ? new Date(Date.now() + LOCK_MS) : null,
          },
        },
      );
    }
    return fail("bad_credentials");
  }

  if (admin.status !== "active") return fail("inactive");

  await clearRateLimit("admin-login", meta.ip);
  return afterFirstStep(admin, meta, formData.get("remember") === "on", String(formData.get("next") ?? ""), "password");
}

export async function logoutAction(): Promise<void> {
  await destroyCurrentSession();
  redirect("/admin/login");
}

const forgotSchema = z.object({ email: z.email("Enter a valid email address") });

export async function forgotPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = forgotSchema.safeParse({ email: formData.get("email") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const email = parsed.data.email.toLowerCase().trim();
  const meta = await getRequestMeta();
  // The same answer whether or not the account exists.
  const done: FormState = {
    ok: true,
    message:
      "If an account exists for that email, a reset link has been sent. The link works for 1 hour.",
  };

  const limit = await checkRateLimit({
    scope: "admin-forgot",
    identifier: meta.ip,
    max: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!limit.allowed) return { error: "Too many requests. Please try again later." };
  // Per email too, so one inbox cannot be flooded from many addresses.
  const perEmail = await checkRateLimit({ scope: "admin-forgot-email", identifier: email, max: 3, windowMs: 60 * 60 * 1000 });
  if (!perEmail.allowed) return done;

  await connectDb();
  const admin = await Admin.findOne({ email, status: "active" });
  if (!admin) return done;

  const token = newToken();
  await Admin.updateOne(
    { _id: admin._id },
    {
      $set: {
        reset_token_hash: hashToken(token),
        reset_expires_at: new Date(Date.now() + RESET_LINK_MS),
      },
    },
  );

  const [site, base] = await Promise.all([getSite(), getSiteUrl()]);
  const siteName = site?.name || "your website";
  await sendMail({
    source: "Password reset",
    to: admin.email,
    subject: `Reset your password — ${siteName}`,
    text: `Hello ${admin.first_name},\n\nWe received a request to reset the password of your admin account on ${siteName}. The link below works for 1 hour.\n\nIf you did not ask for this, you can ignore this email. Your password stays the same.`,
    action: {
      label: "Reset password",
      url: `${base}/admin/reset-password?token=${token}`,
    },
    template: {
      type: "password_reset",
      vars: {
        name: admin.first_name,
        email: admin.email,
        link: `${base}/admin/reset-password?token=${token}`,
        site_name: siteName,
      },
    },
  });

  return done;
}

const newPasswordSchema = z
  .object({
    token: z.string().min(20),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export async function resetPasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = newPasswordSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  await connectDb();
  const admin = await Admin.findOne({
    reset_token_hash: hashToken(parsed.data.token),
    reset_expires_at: { $gt: new Date() },
    status: "active",
  });
  if (!admin) return { error: "This reset link is not valid any more. Please request a new one." };

  await Admin.updateOne(
    { _id: admin._id },
    {
      $set: {
        password_hash: await hashPassword(parsed.data.password),
        reset_token_hash: "",
        reset_expires_at: null,
        login_attempts: 0,
        locked_until: null,
        trusted_devices: [],
      },
    },
  );
  // A password reset signs the account out everywhere.
  await revokeAllSessions(String(admin._id));
  const meta = await getRequestMeta();
  await logActivity({
    module: "Team",
    action: "password_reset",
    actorId: String(admin._id),
    actorName: `${admin.first_name} ${admin.last_name}`.trim(),
    targetId: String(admin._id),
    summary: "Password reset by email link",
    ip: meta.ip,
  });

  redirect("/admin/login?reset=1");
}

const acceptInviteSchema = z
  .object({
    token: z.string().min(20),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export async function acceptInviteAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = acceptInviteSchema.safeParse({
    token: formData.get("token"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  await connectDb();
  const admin = await Admin.findOne({
    invite_token_hash: hashToken(parsed.data.token),
    invite_expires_at: { $gt: new Date() },
    status: "invited",
  });
  if (!admin) return { error: "This invitation is not valid any more. Ask for a new one." };

  await Admin.updateOne(
    { _id: admin._id },
    {
      $set: {
        password_hash: await hashPassword(parsed.data.password),
        invite_token_hash: "",
        invite_expires_at: null,
        status: "active",
        email_verified_at: new Date(),
      },
    },
  );

  redirect("/admin/login?joined=1");
}
