import crypto from "crypto";
import fs from "fs";
import bcrypt from "bcryptjs";
import { getEnv, reloadEnvFiles } from "@/lib/config/env";
import { connectDb, disconnectDb } from "@/lib/db";
import { encryptSecret } from "@/lib/security/crypto";
import { deriveRootDomain } from "@/lib/platform/hosts";
import { createAndSeedWebsite, sanitizeSiteSlug } from "@/lib/platform/seed-website";
import { runWithWebsite, toWebsiteContext } from "@/lib/tenant/context";
import { Setting, type PaymentSettings } from "@/models/Setting";
import { SuperAdmin } from "@/models/SuperAdmin";
import { Website } from "@/models/Website";
import { PAYMENT_GATEWAYS } from "./data";
import type { InstallInput } from "./schema";
import { ENV_FILE, LOCK_FILE } from "./state";

/** Quotes a value for the env file. `$` is escaped so it is never treated as a variable. */
function envValue(value: string | number | boolean): string {
  const text = String(value);
  if (/^[A-Za-z0-9_.:\/@+\-]*$/.test(text)) return text;
  return `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\$/g, "\\$")}"`;
}

function slugify(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 12) || "app"
  );
}

export function buildEnvFile(input: InstallInput): string {
  const { database, redis, app, smtp } = input;
  const prefix =
    redis.keyPrefix || `${slugify(app.siteName)}-${crypto.randomBytes(2).toString("hex")}`;

  const cleanAppUrl = app.url.replace(/\/+$/, "");
  let appHost = "localhost";
  try {
    appHost = new URL(cleanAppUrl).hostname.toLowerCase();
  } catch {}
  const platformHostsValue = appHost === "localhost" ? "localhost,127.0.0.1" : appHost;
  const rootDomainValue = deriveRootDomain(appHost);

  const sections: Array<[string, Record<string, string | number | boolean>]> = [
    [
      "Application",
      {
        APP_URL: cleanAppUrl,
        PLATFORM_HOSTS: platformHostsValue,
        PLATFORM_ROOT_DOMAIN: rootDomainValue,
      },
    ],
    [
      "Database",
      {
        DB_HOST: database.host,
        DB_PORT: database.port,
        DB_NAME: database.name,
        DB_USERNAME: database.username,
        DB_PASSWORD: database.password,
        DB_AUTH_SOURCE: database.authSource || "admin",
      },
    ],
    [
      "Redis",
      {
        REDIS_ENABLED: redis.enabled,
        REDIS_HOST: redis.host,
        REDIS_PORT: redis.port,
        REDIS_DB: redis.db,
        REDIS_PASSWORD: redis.password,
        REDIS_KEY_PREFIX: `${prefix}:cache:`,
        QUEUE_KEY_PREFIX: `${prefix}:queue:`,
      },
    ],
    [
      "Secrets — generated at install. Changing them signs everyone out and makes stored secrets unreadable.",
      {
        JWT_SECRET: crypto.randomBytes(48).toString("hex"),
        COOKIE_SECRET: crypto.randomBytes(32).toString("hex"),
        ENCRYPTION_KEY: crypto.randomBytes(32).toString("hex"),
        BCRYPT_ROUNDS: 12,
      },
    ],
    [
      "Email",
      {
        SMTP_HOST: smtp.host,
        SMTP_PORT: smtp.port,
        SMTP_SECURE: smtp.secure,
        SMTP_USER: smtp.username,
        SMTP_PASS: smtp.password,
        EMAIL_FROM_NAME: smtp.fromName || app.siteName,
        EMAIL_FROM_ADDRESS: smtp.fromAddress,
        EMAIL_QUEUE_ENABLED: smtp.queueEnabled && redis.enabled,
      },
    ],
    ["Uploads", { UPLOAD_DIR: "./public/uploads", MAX_FILE_SIZE: 209715200 }],
    [
      "Rate limiting",
      { RATE_LIMIT_MAX: 100, RATE_LIMIT_WINDOW_MS: 60000, RATE_LIMIT_BAN_MS: 3600000 },
    ],
    ["Logging", { LOG_LEVEL: "info", LOG_FILE_ENABLED: true, LOG_DIR: "./logs" }],
  ];

  return (
    sections
      .map(
        ([title, values]) =>
          `# ${title}\n` +
          Object.entries(values)
            .map(([key, value]) => `${key}=${envValue(value)}`)
            .join("\n"),
      )
      .join("\n\n") + "\n"
  );
}

async function seed(input: InstallInput): Promise<void> {
  const { app, website, ecommerce, admin } = input;
  const isStore = website.type === "ecommerce";
  const email = admin.email.toLowerCase().trim();
  const passwordHash = await bcrypt.hash(admin.password, getEnv().BCRYPT_ROUNDS);
  const fullName = `${admin.firstName} ${admin.lastName}`.trim() || "Administrator";

  const hasSuper = await SuperAdmin.exists({ email });
  if (!hasSuper) {
    await new SuperAdmin({
      name: fullName,
      email,
      password_hash: passwordHash,
      status: "active",
      is_primary: true,
    }).save();
  }

  const baseSlug = sanitizeSiteSlug(app.siteName) || "main";
  let slug = baseSlug;
  let idx = 1;
  while (await Website.exists({ slug })) slug = `${baseSlug}-${idx++}`;

  const site = await createAndSeedWebsite({
    name: app.siteName,
    slug,
    type: website.type,
    timezone: app.timezone,
    defaultLanguage: website.defaultLanguage,
    currencyCode: isStore ? ecommerce.currency : "USD",
    adminEmail: email,
    adminPasswordHash: passwordHash,
    adminFirstName: admin.firstName,
    adminLastName: admin.lastName,
    adminPhone: admin.phone,
    isDefault: true,
  });

  if (isStore) {
    const ctx = toWebsiteContext(site, true);
    await runWithWebsite(ctx, async () => {
      const payments = {} as PaymentSettings;
      for (const gateway of PAYMENT_GATEWAYS) {
        const entry = ecommerce.gateways[gateway.id];
        const enabled = entry.enabled;
        payments[gateway.id] = {
          enabled,
          publicKey: enabled ? entry.publicKey : "",
          secretEncrypted: enabled ? encryptSecret(entry.secret) : "",
        };
      }
      await Setting.updateOne({ key: "payments" }, { $set: { value: payments } }, { upsert: true });
    });
  }
}

/**
 * Writes the env file, seeds the database and writes the lock file.
 * If anything fails, the env file is removed again so the wizard can be retried cleanly.
 */
export async function runInstall(input: InstallInput): Promise<void> {
  fs.writeFileSync(ENV_FILE, buildEnvFile(input), { encoding: "utf-8", mode: 0o600 });

  try {
    reloadEnvFiles();
    getEnv();
    await disconnectDb().catch(() => {});
    await connectDb();
    await seed(input);
    fs.writeFileSync(LOCK_FILE, new Date().toISOString(), "utf-8");
  } catch (error) {
    await disconnectDb().catch(() => {});
    fs.rmSync(ENV_FILE, { force: true });
    throw error;
  }
}
