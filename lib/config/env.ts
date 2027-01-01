import fs from "fs";
import path from "path";
import { loadEnvConfig } from "@next/env";
import { z } from "zod";

const bool = z
  .enum(["true", "false"])
  .default("false")
  .transform((v) => v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  APP_URL: z.url(),

  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(27017),
  DB_NAME: z.string().min(1),
  DB_USERNAME: z.string().default(""),
  DB_PASSWORD: z.string().default(""),
  DB_AUTH_SOURCE: z.string().default("admin"),

  REDIS_ENABLED: bool,
  REDIS_HOST: z.string().default("127.0.0.1"),
  REDIS_PORT: z.coerce.number().int().positive().default(6379),
  REDIS_DB: z.coerce.number().int().min(0).default(0),
  REDIS_PASSWORD: z.string().default(""),
  REDIS_KEY_PREFIX: z.string().default("app:cache:"),
  QUEUE_KEY_PREFIX: z.string().default("app:queue:"),

  JWT_SECRET: z.string().min(32),
  COOKIE_SECRET: z.string().min(32),
  // 32 bytes, hex encoded. Used to encrypt secrets stored in the database.
  ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),

  SMTP_HOST: z.string().default(""),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: bool,
  SMTP_USER: z.string().default(""),
  SMTP_PASS: z.string().default(""),
  EMAIL_FROM_NAME: z.string().default(""),
  EMAIL_FROM_ADDRESS: z.string().default(""),
  EMAIL_QUEUE_ENABLED: bool,

  UPLOAD_DIR: z.string().default("./public/uploads"),
  MAX_FILE_SIZE: z.coerce.number().int().positive().default(209715200),

  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_BAN_MS: z.coerce.number().int().min(0).default(3600000),
  // Read by lib/http/client-ip.ts (also used by proxy.ts, so it reads process.env itself).
  TRUSTED_PROXY_HOPS: z.coerce.number().int().min(0).default(1),

  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  LOG_FILE_ENABLED: bool,
  LOG_DIR: z.string().default("./logs"),

  /**
   * CKEditor 5 licence key for the page grid editor. "GPL" uses the free GPL licence; put a
   * commercial key here if the project is not distributed under the GPL.
   */
  CKEDITOR_LICENSE_KEY: z.string().default("GPL"),

  /**
   * MaxMind-format country database (.mmdb, e.g. GeoLite2-Country.mmdb) for visitor countries when
   * no CDN header gives one. Read by lib/geoip.ts. Empty: CDN headers only.
   */
  GEOIP_DB: z.string().default(""),

  /** Telegram Bot API address. Only changed for tests. */
  TELEGRAM_API_URL: z.string().url().default("https://api.telegram.org"),

  /** Folder name under themes/ to use for the website. Empty: the built-in design. */
  THEME: z
    .string()
    .regex(/^[a-z0-9_-]*$/i)
    .default(""),

  /** Comma-separated hostnames serving the platform (Super Admin /super-admin). */
  PLATFORM_HOSTS: z.string().default(""),
  /** Root domain for tenant subdomains (<slug>.<PLATFORM_ROOT_DOMAIN>). */
  PLATFORM_ROOT_DOMAIN: z.string().default(""),
  /** Public IPv4 address(es) of this server for custom domain DNS verification. */
  PLATFORM_IPS: z.string().default(""),
  /** Optional Vercel REST API credentials for automatic project domain + SSL provisioning. */
  VERCEL_TOKEN: z.string().default(""),
  VERCEL_PROJECT_ID: z.string().default(""),
  VERCEL_TEAM_ID: z.string().default(""),
  /** Optional Super Admin seed values for scripts/seed-super-admin. */
  SEED_ADMIN_NAME: z.string().default("Super Admin"),
  SEED_ADMIN_EMAIL: z.string().default(""),
  SEED_ADMIN_PASSWORD: z.string().default(""),
});

export type Env = z.infer<typeof schema>;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

let cached: Env | null = null;

const silentLog = { info: () => {}, error: () => {} };

/**
 * Re-reads the env files from disk into process.env. Needed right after the install
 * wizard writes the env file, because the running server loaded its env before that.
 */
export function reloadEnvFiles(): void {
  const envPath = path.join(process.cwd(), ".env.local");
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, "utf-8");
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      }
      process.env[key] = val;
    }
  }
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production", silentLog, true);
  cached = null;
}

export function getEnv(): Env {
  if (cached) return cached;

  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  const rawEnv =
    process.env.VERCEL && !process.env.APP_URL && vercelHost
      ? { ...process.env, APP_URL: `https://${vercelHost}` }
      : process.env;

  let parsed = schema.safeParse(rawEnv);
  if (!parsed.success) {
    reloadEnvFiles();
    parsed = schema.safeParse(
      process.env.VERCEL && !process.env.APP_URL && vercelHost
        ? { ...process.env, APP_URL: `https://${vercelHost}` }
        : process.env,
    );
  }
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new ConfigError(`Invalid or missing environment configuration — ${details}`);
  }

  cached = parsed.data;
  return cached;
}
