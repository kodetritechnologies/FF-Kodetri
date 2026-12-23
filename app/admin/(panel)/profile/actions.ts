"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { getCurrentAdmin } from "@/lib/auth/current";
import { hashPassword, passwordSchema, verifyPassword } from "@/lib/auth/password";
import { revokeAllSessions } from "@/lib/auth/session";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { Admin } from "@/models/Admin";
import { Session } from "@/models/Session";

const SIGNED_OUT = "Your session has ended. Please sign in again.";

function toFieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) out[String(issue.path[0])] ??= issue.message;
  return out;
}

const profileSchema = z.object({
  firstName: z.string().trim().min(1, "First name is required").max(60),
  lastName: z.string().trim().max(60),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[0-9+\-\s()]*$/, "Enter a valid phone number"),
  street: z.string().trim().max(200),
  city: z.string().trim().max(100),
  state: z.string().trim().max(100),
  country: z.string().trim().max(100),
  zip: z.string().trim().max(20).regex(/^[A-Za-z0-9 -]*$/, "Enter a valid ZIP / postal code"),
});

export async function updateProfileAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: SIGNED_OUT };

  const parsed = profileSchema.safeParse({
    firstName: formData.get("firstName"),
    lastName: formData.get("lastName") ?? "",
    phone: formData.get("phone") ?? "",
    street: formData.get("street") ?? "",
    city: formData.get("city") ?? "",
    state: formData.get("state") ?? "",
    country: formData.get("country") ?? "",
    zip: formData.get("zip") ?? "",
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  await connectDb();
  await Admin.updateOne(
    { _id: admin.id },
    {
      $set: {
        first_name: parsed.data.firstName,
        last_name: parsed.data.lastName,
        phone: parsed.data.phone,
        address: { street: parsed.data.street, city: parsed.data.city, state: parsed.data.state, country: parsed.data.country, zip: parsed.data.zip },
      },
    },
  );
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Profile saved." };
}

const passwordChangeSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  })
  .refine((v) => v.password !== v.currentPassword, {
    path: ["password"],
    message: "Choose a password different from the current one",
  });

export async function changePasswordAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const admin = await getCurrentAdmin();
  if (!admin) return { error: SIGNED_OUT };

  const parsed = passwordChangeSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: toFieldErrors(parsed.error) };

  await connectDb();
  const record = await Admin.findById(admin.id).select("+password_hash");
  if (
    !record ||
    !(await verifyPassword(parsed.data.currentPassword, record.password_hash || undefined))
  ) {
    return { fieldErrors: { currentPassword: "The current password is not correct" } };
  }

  await Admin.updateOne(
    { _id: admin.id },
    {
      $set: {
        password_hash: await hashPassword(parsed.data.password),
        // A pending reset link and remembered 2FA devices stop working too.
        reset_token_hash: "",
        reset_expires_at: null,
        trusted_devices: [],
      },
    },
  );
  // Other browsers are signed out; this one stays signed in.
  await revokeAllSessions(admin.id, admin.sessionHash);
  await logActivity({
    module: "Team",
    action: "password_changed",
    actorId: admin.id,
    actorName: admin.name,
    targetId: admin.id,
    summary: "Changed own password",
  });
  revalidatePath("/admin/profile");
  return { ok: true, message: "Password changed. Other devices have been signed out." };
}

export async function revokeSessionAction(formData: FormData): Promise<void> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");

  const id = String(formData.get("id") ?? "");
  if (/^[0-9a-f]{24}$/.test(id)) {
    await connectDb();
    // Scoped to the signed-in admin, so nobody can end someone else's session by guessing ids.
    await Session.deleteOne({ _id: id, admin: admin.id, token_hash: { $ne: admin.sessionHash } });
  }
  redirect("/admin/profile?notice=session_ended");
}

export async function revokeOtherSessionsAction(): Promise<void> {
  const admin = await getCurrentAdmin();
  if (!admin) redirect("/admin/login");
  await revokeAllSessions(admin.id, admin.sessionHash);
  redirect("/admin/profile?notice=others_ended");
}
