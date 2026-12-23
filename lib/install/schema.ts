import { z } from "zod";

// Shared by the wizard (per-step checks in the browser) and the server (final check).
// Keep this file free of Node-only imports.

// Values end up in an env file, one per line, so line breaks are never allowed.
const line = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\r\n]*$/, "Line breaks are not allowed");

const host = line(500)
  .min(1, "Host is required")
  .regex(/^[a-zA-Z0-9.\-_:/@?&=]+$/, "Enter a host name or IP address");

const port = z.coerce
  .number({ error: "Enter a port number" })
  .int()
  .min(1, "Enter a valid port")
  .max(65535, "Enter a valid port");

export const databaseSchema = z.object({
  host,
  port,
  name: line(63)
    .min(1, "Database name is required")
    .regex(/^[a-zA-Z0-9_\-]+$/, "Use letters, numbers, - and _ only"),
  username: line(),
  password: line(),
  authSource: line(63).regex(/^[a-zA-Z0-9_\-]*$/, "Use letters, numbers, - and _ only"),
});

export const redisSchema = z.object({
  enabled: z.boolean(),
  host,
  port,
  db: z.coerce.number().int().min(0, "Use 0 to 15").max(15, "Use 0 to 15"),
  password: line(),
  keyPrefix: line(40).regex(/^[a-zA-Z0-9_\-]*$/, "Use letters, numbers, - and _ only"),
});

export const appSchema = z.object({
  siteName: line(80).min(1, "Site name is required"),
  url: line(255)
    .min(1, "Site URL is required")
    .regex(/^https?:\/\/[^\s/]+(\/[^\s]*)?$/, "Enter a full URL starting with http:// or https://"),
  timezone: line(64).min(1, "Timezone is required"),
});

export const websiteSchema = z
  .object({
    type: z.enum(["informative", "ecommerce"]),
    languages: z.array(line(8)).min(1, "Pick at least one language"),
    defaultLanguage: line(8).min(1, "Pick a default language"),
  })
  .refine((v) => v.languages.includes(v.defaultLanguage), {
    path: ["defaultLanguage"],
    message: "The default language must be one of the selected languages",
  });

const gatewaySchema = z
  .object({
    enabled: z.boolean(),
    publicKey: line(300),
    secret: line(300),
  })
  .refine((v) => !v.enabled || (v.publicKey.length > 0 && v.secret.length > 0), {
    path: ["publicKey"],
    message: "Enter both keys or switch this gateway off",
  });

export const ecommerceSchema = z.object({
  currency: line(3).min(3, "Pick a currency"),
  gateways: z.object({
    stripe: gatewaySchema,
    razorpay: gatewaySchema,
    paypal: gatewaySchema,
    phonepe: gatewaySchema,
  }),
});

export const smtpSchema = z
  .object({
    host: line(255).regex(/^[a-zA-Z0-9.\-_]*$/, "Enter a host name or IP address"),
    port,
    secure: z.boolean(),
    username: line(),
    password: line(),
    fromName: line(80),
    fromAddress: z.union([z.literal(""), z.email("Enter a valid email address")]),
    queueEnabled: z.boolean(),
  })
  .refine((v) => !v.host || v.fromAddress.length > 0, {
    path: ["fromAddress"],
    message: "A sender address is required when SMTP is set up",
  });

export const adminSchema = z
  .object({
    firstName: line(60).min(1, "First name is required"),
    lastName: line(60),
    email: z.email("Enter a valid email address"),
    phone: line(30).regex(/^[0-9+\-\s()]*$/, "Enter a valid phone number"),
    password: z
      .string()
      .min(8, "Use at least 8 characters")
      .max(128)
      .regex(/[A-Za-z]/, "Include at least one letter")
      .regex(/[0-9]/, "Include at least one number"),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const installSchema = z
  .object({
    database: databaseSchema,
    redis: redisSchema,
    app: appSchema,
    website: websiteSchema,
    ecommerce: ecommerceSchema,
    smtp: smtpSchema,
    admin: adminSchema,
  })
  .refine((v) => !v.smtp.queueEnabled || v.redis.enabled, {
    path: ["smtp", "queueEnabled"],
    message: "The email queue needs Redis to be enabled",
  });

export type InstallInput = z.infer<typeof installSchema>;

export type FieldErrors = Record<string, string>;

/** Flattens validation issues to { "section.field": "message" }, first message per field. */
export function toFieldErrors(error: z.ZodError, prefix = ""): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = [prefix, ...issue.path].filter((p) => p !== "").join(".");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
