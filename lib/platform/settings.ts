import "server-only";
import { credentialDef, type CredentialView } from "@/lib/credentials-def";
import { buildCredentialView, type StoredCredentialShape } from "@/lib/credentials-helpers";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import type { SmtpTransportConfig } from "@/lib/mail-core";
import { type PaymentGatewayId, type PaymentGatewayView, PAYMENT_GATEWAY_DEFS } from "@/lib/payment-gateways";
import {
  buildPaymentGatewayViews,
  decryptStoredGatewaySecrets,
  normalizeStoredGateways,
  type StoredGateway,
} from "@/lib/payments-helpers";
import { decryptSecret } from "@/lib/security/crypto";
import { PlatformSetting } from "@/models/PlatformSetting";

const logger = createLogger("platform-settings");

export const PLATFORM_SMTP_KEY = "credentials:smtp";
export const PLATFORM_PAYMENTS_KEY = "payments";

/** Online payment gateways configurable in Super Admin for paid websites/subscriptions. */
export const PLATFORM_PAYMENT_GATEWAY_IDS: PaymentGatewayId[] = [
  "stripe",
  "razorpay",
  "phonepe",
  "paytm",
  "paypal",
];

export async function getPlatformSetting<T = unknown>(key: string): Promise<T | null> {
  await connectDb();
  const doc = await PlatformSetting.findOne({ key }).lean();
  return (doc?.value as T | undefined) ?? null;
}

export async function savePlatformSetting(key: string, value: unknown): Promise<void> {
  await connectDb();
  await PlatformSetting.updateOne({ key }, { $set: { value } }, { upsert: true });
}

export async function getStoredPlatformSmtp(): Promise<StoredCredentialShape> {
  const raw = await getPlatformSetting<Partial<StoredCredentialShape>>(PLATFORM_SMTP_KEY);
  return {
    enabled: raw?.enabled === true,
    values: raw?.values && typeof raw.values === "object" ? raw.values : {},
  };
}

export async function platformSmtpView(): Promise<CredentialView> {
  const def = credentialDef("smtp")!;
  return buildCredentialView(def, await getStoredPlatformSmtp());
}

export async function activePlatformSmtp(): Promise<Record<string, string | boolean> | null> {
  const stored = await getStoredPlatformSmtp();
  if (!stored.enabled) return null;
  const def = credentialDef("smtp")!;
  const values: Record<string, string | boolean> = { ...stored.values };
  try {
    for (const field of def.fields) {
      if (field.secret && typeof values[field.name] === "string") {
        values[field.name] = decryptSecret(values[field.name] as string);
      }
    }
  } catch (error) {
    logger.error(
      "Saved Super Admin SMTP credentials could not be decrypted (was ENCRYPTION_KEY changed?)",
      error,
    );
    return null;
  }
  return values;
}

export interface PlatformMailConfig extends SmtpTransportConfig {
  source: "super_admin" | "env";
}

/** Platform SMTP: Super Admin SMTP settings when switched on, otherwise .env fallback. */
export async function platformMailConfig(env: {
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER: string;
  SMTP_PASS: string;
  EMAIL_FROM_NAME: string;
  EMAIL_FROM_ADDRESS: string;
}): Promise<PlatformMailConfig> {
  let smtp: Record<string, string | boolean> | null = null;
  try {
    smtp = await activePlatformSmtp();
  } catch (error) {
    logger.error("Could not read Super Admin SMTP credentials", error);
  }
  if (smtp && smtp.host && smtp.fromAddress) {
    return {
      host: String(smtp.host),
      port: Number(smtp.port) || 587,
      secure: smtp.secure === true,
      user: String(smtp.user ?? ""),
      pass: String(smtp.pass ?? ""),
      fromName: String(smtp.fromName ?? ""),
      fromAddress: String(smtp.fromAddress),
      source: "super_admin",
    };
  }
  return {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    pass: env.SMTP_PASS,
    fromName: env.EMAIL_FROM_NAME,
    fromAddress: env.EMAIL_FROM_ADDRESS,
    source: "env",
  };
}

export async function getStoredPlatformGateways(): Promise<Record<PaymentGatewayId, StoredGateway>> {
  const raw = await getPlatformSetting(PLATFORM_PAYMENTS_KEY);
  return normalizeStoredGateways(raw);
}

export async function savePlatformGateway(
  id: PaymentGatewayId,
  gateway: StoredGateway,
): Promise<void> {
  const all = await getStoredPlatformGateways();
  all[id] = gateway;
  await savePlatformSetting(PLATFORM_PAYMENTS_KEY, all);
}

export async function platformPaymentGatewayViews(): Promise<
  Record<PaymentGatewayId, PaymentGatewayView>
> {
  return buildPaymentGatewayViews(await getStoredPlatformGateways());
}

/** Switched-on platform gateways with decrypted secrets for paid website billing/checkouts. */
export async function enabledPlatformGateways(): Promise<
  Array<{ id: PaymentGatewayId; values: Record<string, string>; secrets: Record<string, string> }>
> {
  const all = await getStoredPlatformGateways();
  const out: Array<{
    id: PaymentGatewayId;
    values: Record<string, string>;
    secrets: Record<string, string>;
  }> = [];
  for (const id of PLATFORM_PAYMENT_GATEWAY_IDS) {
    const gw = all[id];
    const def = PAYMENT_GATEWAY_DEFS.find((d) => d.id === id);
    if (!def || !gw?.enabled) continue;
    out.push({
      id,
      values: gw.values,
      secrets: decryptStoredGatewaySecrets(gw),
    });
  }
  return out;
}
