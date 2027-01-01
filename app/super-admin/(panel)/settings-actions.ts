"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { credentialDef } from "@/lib/credentials-def";
import { validateAndMergeCredential } from "@/lib/credentials-helpers";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { paymentGatewayDef, type PaymentGatewayId } from "@/lib/payment-gateways";
import { validateAndMergeGateway } from "@/lib/payments-helpers";
import { requireSuperAdmin } from "@/lib/platform/auth";
import { sendPlatformMail } from "@/lib/platform/mail";
import { ensurePlatformMailTemplatesSeeded } from "@/lib/platform/mail-templates";
import { isPlatformTemplateType } from "@/lib/platform/mail-templates-def";
import {
  getStoredPlatformGateways,
  getStoredPlatformSmtp,
  PLATFORM_PAYMENT_GATEWAY_IDS,
  PLATFORM_SMTP_KEY,
  savePlatformGateway,
  savePlatformSetting,
} from "@/lib/platform/settings";
import { saveDomainProvisioningConfig } from "@/lib/platform/vercel-domains";
import { plainText, richText } from "@/lib/security/sanitize";
import { PlatformMailLog } from "@/models/PlatformMailLog";
import { PlatformMailTemplate } from "@/models/PlatformMailTemplate";

type Result = { ok: boolean; message: string; errors?: Record<string, string> };

/** Saves Super Admin SMTP credentials in `PlatformSetting` with encrypted password. */
export async function saveSuperSmtpAction(input: unknown): Promise<Result> {
  await requireSuperAdmin();
  const def = credentialDef("smtp")!;
  const current = await getStoredPlatformSmtp();
  const merged = validateAndMergeCredential(def, current, input);
  if (!merged.ok) return { ok: false, message: merged.message, errors: merged.errors };

  await savePlatformSetting(PLATFORM_SMTP_KEY, merged.stored);
  revalidatePath("/super-admin/email");
  return { ok: true, message: def.savedMessage };
}

/** Sends a test email using Super Admin's active SMTP settings and logs the attempt. */
export async function sendSuperTestEmailAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireSuperAdmin();
  const rawTo = String(formData.get("to") ?? "").trim() || user.email;
  const parsed = z.email("Enter a valid recipient email address.").safeParse(rawTo);
  if (!parsed.success) {
    return { fieldErrors: { to: parsed.error.issues[0]?.message ?? "Enter a valid email." } };
  }
  const to = parsed.data.toLowerCase();

  const sent = await sendPlatformMail({
    source: "Test email",
    to,
    subject: "Test email from Platform Control (Super Admin SMTP)",
    text: `Hello ${user.name || "Super Admin"},\n\nThis is a test email from Platform Control using your Super Admin SMTP configuration. Admin OTP emails will be delivered through these credentials.`,
  });

  revalidatePath("/super-admin/email");
  if (sent) {
    return { ok: true, message: `Test email sent to ${to}.` };
  }

  await connectDb();
  const latest = await PlatformMailLog.findOne({ to })
    .sort({ created_at: -1 })
    .select("error")
    .lean();
  const reason = latest?.error ? ` (${latest.error})` : "";
  return {
    error: `Could not send test email${reason}. Check your SMTP settings and save before testing.`,
  };
}

/** Creates or updates a Super Admin platform email template (e.g. admin_login_otp). */
export async function saveSuperMailTemplateAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "").trim();
  const title = plainText(String(formData.get("title") ?? "")).slice(0, 200);
  const chosen = String(formData.get("type") ?? "").trim();
  const type = (chosen === "other" ? String(formData.get("other_type") ?? "") : chosen)
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  const subject = plainText(String(formData.get("subject") ?? "")).slice(0, 300);
  const content = richText(String(formData.get("content") ?? "").slice(0, 200_000));
  const status = formData.get("status") === "inactive" ? "inactive" : "active";

  const fieldErrors: Record<string, string> = {};
  if (!title) fieldErrors.title = "Title is required.";
  if (!chosen) fieldErrors.type = "Select a template type.";
  else if (!isPlatformTemplateType(type)) {
    fieldErrors[chosen === "other" ? "other_type" : "type"] =
      "Use lowercase letters, numbers, and underscores (for example admin_welcome).";
  }
  if (!subject) fieldErrors.subject = "Subject line is required.";
  if (!plainText(content) && !content.includes("<img")) {
    fieldErrors.content = "Message body is required.";
  }
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  await connectDb();
  if (id && !/^[0-9a-f]{24}$/.test(id)) return { error: "Template not found." };
  const existing = id
    ? await PlatformMailTemplate.findOne({ _id: id, deleted_at: null })
    : null;
  if (id && !existing) return { error: "Template not found." };

  const doc = existing ?? new PlatformMailTemplate();
  doc.set({ title, type, subject, content, status });
  await doc.save();

  revalidatePath("/super-admin/email");
  return {
    ok: true,
    message: existing ? `Template "${title}" updated!` : `Template "${title}" created!`,
  };
}

export async function toggleSuperMailTemplateStatusAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  const nextStatus = formData.get("status") === "inactive" ? "inactive" : "active";
  if (!/^[0-9a-f]{24}$/.test(id)) return;
  await connectDb();
  await PlatformMailTemplate.updateOne(
    { _id: id, deleted_at: null },
    { $set: { status: nextStatus } },
  );
  revalidatePath("/super-admin/email");
}

export async function deleteSuperMailTemplateAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  if (!/^[0-9a-f]{24}$/.test(id)) return;
  await connectDb();
  await PlatformMailTemplate.updateOne(
    { _id: id, deleted_at: null },
    { $set: { deleted_at: new Date() } },
  );
  revalidatePath("/super-admin/email");
}

export async function clearSuperMailLogsAction(formData: FormData): Promise<void> {
  await requireSuperAdmin();
  const mode = formData.get("mode") === "all" ? "all" : "failed";
  await connectDb();
  if (mode === "all") {
    await PlatformMailLog.deleteMany({});
  } else {
    await PlatformMailLog.deleteMany({ status: { $in: ["Failed", "Skipped"] } });
  }
  revalidatePath("/super-admin/email");
}

export async function restoreDefaultPlatformTemplatesAction(): Promise<void> {
  await requireSuperAdmin();
  await ensurePlatformMailTemplatesSeeded({ force: true });
  revalidatePath("/super-admin/email");
}

/** Saves one Super Admin payment gateway configuration for paid websites & platform billing. */
export async function saveSuperPaymentGatewayAction(
  id: PaymentGatewayId,
  input: unknown,
): Promise<Result> {
  await requireSuperAdmin();
  if (!PLATFORM_PAYMENT_GATEWAY_IDS.includes(id)) {
    return { ok: false, message: "Unknown payment gateway." };
  }
  const def = paymentGatewayDef(id);
  if (!def) return { ok: false, message: "Unknown payment gateway." };

  const current = (await getStoredPlatformGateways())[id];
  const merged = validateAndMergeGateway(def, current, input);
  if (!merged.ok) return { ok: false, message: merged.message, errors: merged.errors };

  await savePlatformGateway(id, merged.gateway);
  revalidatePath("/super-admin/payments");
  return {
    ok: true,
    message: `Payment "${def.id}" ${merged.isNew ? "created" : "updated"} successfully!`,
  };
}

/** Saves Vercel Project Domains API credentials and default DNS targets for custom domains. */
export async function saveSuperDomainProvisioningAction(input: {
  vercelEnabled: boolean;
  vercelToken?: string;
  vercelProjectId: string;
  vercelTeamId?: string;
  defaultIpv4?: string;
  defaultCname?: string;
}): Promise<Result> {
  await requireSuperAdmin();
  const res = await saveDomainProvisioningConfig(input);
  if (!res.ok) return { ok: false, message: res.message, errors: res.errors };

  revalidatePath("/super-admin/domains");
  revalidatePath("/admin/domains");
  return { ok: true, message: "Custom domain provisioning settings saved!" };
}
