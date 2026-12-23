import { z } from "zod";

/**
 * Shared Zod schemas & slug helpers for `/admin/register`.
 * Keep free of Node-only imports so both Client Components and Server Actions can use it.
 */

export const RESERVED_SITE_SLUGS = new Set([
  "www",
  "admin",
  "super-admin",
  "owner",
  "api",
  "app",
  "mail",
  "cdn",
  "static",
  "assets",
  "media",
  "localhost",
  "root",
  "platform",
  "install",
]);

export const SITE_SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

export function slugifyWebsiteName(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 63);
}

const line = (max = 200) =>
  z
    .string()
    .trim()
    .max(max)
    .regex(/^[^\r\n]*$/, "Line breaks are not allowed");

export const registerWebsiteStepSchema = z.object({
  siteName: line(120).min(1, "Website name is required"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, "Subdomain must be at least 2 characters")
    .max(63, "Subdomain must be 63 characters or fewer")
    .regex(SITE_SLUG_RE, "Use lowercase letters, numbers, and hyphens only")
    .refine((value) => !RESERVED_SITE_SLUGS.has(value), "That subdomain is reserved"),
  timezone: line(80).min(1, "Pick a timezone"),
  regionId: z.string().trim().max(64).optional().default(""),
  countryId: z.string().trim().max(64).optional().default(""),
  stateId: z.string().trim().max(64).optional().default(""),
  cityId: z.string().trim().max(64).optional().default(""),
  postalCode: line(20).optional().default(""),
  landmark: line(160).optional().default(""),
  street: line(250).optional().default(""),
});

export const registerDesignStepSchema = z
  .object({
    categoryId: z.string().trim().max(64).optional().default(""),
    type: z.enum(["informative", "ecommerce"]),
    theme: z
      .string()
      .trim()
      .max(64)
      .regex(/^[a-z0-9_-]*$/i, "Invalid theme"),
    importSample: z.boolean(),
    languages: z.array(line(10)).min(1, "Pick at least one language"),
    defaultLanguage: line(10).min(1, "Pick a default language"),
    currency: line(5).min(3, "Pick a currency"),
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

export const registerStoreStepSchema = z.object({
  gateways: z.object({
    stripe: gatewaySchema,
    razorpay: gatewaySchema,
    paypal: gatewaySchema,
    phonepe: gatewaySchema,
  }),
});

export const registerPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[A-Za-z]/, "Include at least one letter")
  .regex(/[0-9]/, "Include at least one number");

export const registerAdminStepSchema = z
  .object({
    firstName: line(60).min(1, "First name is required"),
    lastName: line(60),
    email: z.email("Enter a valid email address"),
    phone: line(30),
    password: registerPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match",
  });

export const registerCompleteSchema = z.object({
  website: registerWebsiteStepSchema,
  design: registerDesignStepSchema,
  store: registerStoreStepSchema,
  admin: registerAdminStepSchema,
});

export type RegisterCompleteInput = z.infer<typeof registerCompleteSchema>;
export type RegisterFieldErrors = Record<string, string>;

export function zodToFlatErrors(error: z.ZodError, prefix = ""): RegisterFieldErrors {
  const out: RegisterFieldErrors = {};
  for (const issue of error.issues) {
    const key = [prefix, ...issue.path.map(String)].filter(Boolean).join(".");
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}
