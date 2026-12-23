import "server-only";
import { cache } from "react";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { decryptSecret } from "@/lib/security/crypto";
import { Setting } from "@/models/Setting";
import { CREDENTIALS, type CredentialKind, type CredentialView } from "./credentials-def";

const logger = createLogger("credentials");

export const credentialKey = (kind: CredentialKind) => `credentials:${kind}`;

export interface StoredCredential {
  enabled: boolean;
  /** Plain fields as typed; secret fields encrypted. */
  values: Record<string, string | boolean>;
}

async function readAll(): Promise<Map<CredentialKind, StoredCredential>> {
  await connectDb();
  const docs = await Setting.find({
    key: { $in: CREDENTIALS.map((def) => credentialKey(def.kind)) },
  }).lean();
  const map = new Map<CredentialKind, StoredCredential>();
  for (const doc of docs) {
    const kind = doc.key.slice("credentials:".length) as CredentialKind;
    const value = doc.value as Partial<StoredCredential> | null;
    map.set(kind, {
      enabled: value?.enabled === true,
      values: value?.values && typeof value.values === "object" ? value.values : {},
    });
  }
  return map;
}

export async function getStoredCredential(kind: CredentialKind): Promise<StoredCredential> {
  return (await readAll()).get(kind) ?? { enabled: false, values: {} };
}

/** Every service as the admin screen may see it: no secret leaves the server. */
export async function credentialViews(): Promise<Record<CredentialKind, CredentialView>> {
  const all = await readAll();
  const result = {} as Record<CredentialKind, CredentialView>;
  for (const def of CREDENTIALS) {
    const stored = all.get(def.kind) ?? { enabled: false, values: {} };
    const values: Record<string, string | boolean> = {};
    const savedSecrets: string[] = [];
    for (const field of def.fields) {
      const value = stored.values[field.name];
      if (field.secret) {
        if (typeof value === "string" && value) savedSecrets.push(field.name);
        values[field.name] = "";
      } else
        values[field.name] =
          field.type === "switch" ? value === true : typeof value === "string" ? value : "";
    }
    result[def.kind] = { enabled: stored.enabled, values, savedSecrets };
  }
  return result;
}

/** A switched-on service with its secrets decrypted, for server code that uses it. */
export async function activeCredential(
  kind: CredentialKind,
): Promise<Record<string, string | boolean> | null> {
  const stored = await getStoredCredential(kind);
  if (!stored.enabled) return null;
  const def = CREDENTIALS.find((item) => item.kind === kind)!;
  const values: Record<string, string | boolean> = { ...stored.values };
  try {
    for (const field of def.fields)
      if (field.secret && typeof values[field.name] === "string")
        values[field.name] = decryptSecret(values[field.name] as string);
  } catch (error) {
    logger.error(
      `Saved ${kind} credentials could not be decrypted (was ENCRYPTION_KEY changed?)`,
      error,
    );
    return null;
  }
  return values;
}

export interface MailConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  fromName: string;
  fromAddress: string;
  /** Where the settings came from, for the Settings → Email screen. */
  source: "credentials" | "env";
}

/** SMTP settings: Credentials Setting when switched on, otherwise .env.local. */
export async function mailConfig(env: {
  SMTP_HOST: string;
  SMTP_PORT: number;
  SMTP_SECURE: boolean;
  SMTP_USER: string;
  SMTP_PASS: string;
  EMAIL_FROM_NAME: string;
  EMAIL_FROM_ADDRESS: string;
}): Promise<MailConfig> {
  let smtp: Record<string, string | boolean> | null = null;
  try {
    smtp = await activeCredential("smtp");
  } catch (error) {
    logger.error("Could not read the SMTP credentials", error);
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
      source: "credentials",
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

/** reCAPTCHA keys while it is switched on. Cached per request. */
export const recaptchaKeys = cache(
  async (): Promise<{ siteKey: string; secretKey: string } | null> => {
    try {
      const value = await activeCredential("recaptcha");
      if (!value?.site_key || !value.secret_key) return null;
      return { siteKey: String(value.site_key), secretKey: String(value.secret_key) };
    } catch {
      return null;
    }
  },
);
