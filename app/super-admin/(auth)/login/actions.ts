"use server";

import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { z } from "zod";
import { hashPassword, passwordSchema, verifyPassword } from "@/lib/auth/password";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { getRequestMeta } from "@/lib/http/request-meta";
import { createPlatformSession, destroyPlatformSession } from "@/lib/platform/auth";
import { checkRateLimit, clearRateLimit } from "@/lib/security/rate-limit";
import { SuperAdmin } from "@/models/SuperAdmin";

const MAX_FAILED = 5;
const LOCK_MS = 15 * 60 * 1000;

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

export async function superAdminLoginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const meta = await getRequestMeta();
  const limit = await checkRateLimit({
    scope: "super-admin-login",
    identifier: meta.ip,
    max: 10,
    windowMs: 5 * 60 * 1000,
    banMs: LOCK_MS,
  });
  if (!limit.allowed) {
    const mins = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60));
    return { error: `Too many attempts. Try again in ${mins} minute${mins === 1 ? "" : "s"}.` };
  }

  await connectDb();
  const email = parsed.data.email.toLowerCase().trim();
  const user = await SuperAdmin.findOne({ email }).select("+password_hash");

  if (user?.locked_until && user.locked_until.getTime() > Date.now()) {
    await verifyPassword(parsed.data.password, undefined);
    return { error: "Account locked for a few minutes after too many failed attempts." };
  }

  const ok = await verifyPassword(parsed.data.password, user?.password_hash || undefined);
  if (!user || !ok) {
    if (user) {
      const attempts = (user.login_attempts ?? 0) + 1;
      const lock = attempts >= MAX_FAILED;
      await SuperAdmin.updateOne(
        { _id: user._id },
        {
          $set: {
            login_attempts: lock ? 0 : attempts,
            locked_until: lock ? new Date(Date.now() + LOCK_MS) : null,
          },
        },
      );
    }
    return { error: "The email or password is not correct." };
  }

  if (user.status !== "active") {
    return { error: "This Super Admin account is inactive." };
  }

  await clearRateLimit("super-admin-login", meta.ip);
  await SuperAdmin.updateOne(
    { _id: user._id },
    { $set: { login_attempts: 0, locked_until: null, last_login_at: new Date() } },
  );
  await createPlatformSession("super_admin", String(user._id), meta, formData.get("remember") === "on");

  const next = String(formData.get("next") ?? "/super-admin");
  redirect(next.startsWith("/super-admin") && !next.startsWith("//") ? next : "/super-admin");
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
