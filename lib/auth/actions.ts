"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { getRequestMeta } from "@/lib/http/request-meta";
import { activeCredential } from "@/lib/credentials";
import { sendMail } from "@/lib/mail";
import { sendPlatformMail } from "@/lib/platform/mail";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getSite, getSiteUrl } from "@/lib/site";
import { Admin } from "@/models/Admin";
import { hashPassword, passwordSchema } from "./password";
import { destroyCurrentSession, revokeAllSessions } from "./session";
import { hashToken, newToken } from "./tokens";

const RESET_LINK_MS = 60 * 60 * 1000;

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "_");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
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

  const [site, base, siteSmtp] = await Promise.all([
    getSite(),
    getSiteUrl(),
    activeCredential("smtp").catch(() => null),
  ]);
  const siteName = site?.name || "your website";
  const resetUrl = `${base}/admin/reset-password?token=${token}`;
  const mailPayload = {
    source: "Password reset",
    to: admin.email,
    subject: `Reset your password — ${siteName}`,
    text: `Hello ${admin.first_name},\n\nWe received a request to reset the password of your admin account on ${siteName}. The link below works for 1 hour.\n\nIf you did not ask for this, you can ignore this email. Your password stays the same.`,
    action: {
      label: "Reset password",
      url: resetUrl,
    },
  };
  if (siteSmtp && siteSmtp.host && siteSmtp.fromAddress) {
    await sendMail({
      ...mailPayload,
      template: {
        type: "password_reset",
        vars: {
          name: admin.first_name,
          email: admin.email,
          link: resetUrl,
          site_name: siteName,
        },
      },
    });
  } else {
    await sendPlatformMail({
      ...mailPayload,
      template: {
        type: "admin_password_reset",
        vars: {
          name: admin.first_name,
          email: admin.email,
          link: resetUrl,
          site_name: siteName,
        },
      },
    });
  }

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
