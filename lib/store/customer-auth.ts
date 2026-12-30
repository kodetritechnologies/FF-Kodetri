import "server-only";
import { createHmac, randomInt, timingSafeEqual } from "crypto";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { getAuthOtpCode } from "@/lib/auth/otp";
import { hashToken, newToken } from "@/lib/auth/tokens";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { getClientIp } from "@/lib/http/request";
import { sendMail } from "@/lib/mail";
import { escapeMailHtml } from "@/lib/mail-core";
import { normalizePhone, sendSms } from "@/lib/notifications/channels";
import { activeCredential } from "@/lib/credentials";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getSite, getSiteUrl } from "@/lib/site";
import { getWebsiteSettings } from "@/lib/website-settings";
import { notify } from "@/lib/notifications";
import { Customer } from "@/models/Customer";
import { apiIdentity } from "./api-identity";
import { getRegisterFields } from "./register-form";
import { validateExtra } from "./register-form-def";
import { CustomerSession } from "@/models/CustomerSession";
import { LoginLog } from "@/models/LoginLog";

export const CUSTOMER_COOKIE = "customer_session";

const sameHash = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const SESSION_DAYS = 30;
const CODE_MINUTES = 10;
const MAX_FAILS = 5;
const LOCK_MINUTES = 15;

export type AuthMethod = "email_password" | "email_otp" | "mobile_otp";

export class CustomerAuthError extends Error {}

function isLocalHostString(raw: string): boolean {
  const clean = raw.trim().toLowerCase().replace(/^https?:\/\//, "").split("/")[0]?.split(":")[0] ?? "";
  return clean === "localhost" || clean === "127.0.0.1" || clean.endsWith(".localhost");
}

/** True on local dev or localhost runs so fixed 123456 OTP works without external mail/SMS setup. */
export async function isLocalAuthEnvironment(): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") return true;
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") || h.get("host") || "";
    if (host && isLocalHostString(host)) return true;
  } catch {
    // Ignore outside request context
  }
  return isLocalHostString(getEnv().APP_URL);
}

/** How customers sign in (Website Setting → Customer Authentication Method). */
export async function authMethod(): Promise<AuthMethod> {
  const settings = await getWebsiteSettings();
  const method = settings.auth_preference?.method;
  if (method === "email_otp") return "email_otp";
  // Mobile codes need an SMS service in production; on localhost we allow mobile_otp with the fixed local code.
  if (
    method === "mobile_otp" &&
    ((await isLocalAuthEnvironment()) || (await activeCredential("twilio").catch(() => null)))
  ) {
    return "mobile_otp";
  }
  return "email_password";
}

async function requestMeta() {
  const list = await headers();
  return { ip: getClientIp(list), userAgent: (list.get("user-agent") ?? "").slice(0, 300) };
}

async function limited(scope: string, identifier: string, max: number): Promise<void> {
  const result = await checkRateLimit({ scope, identifier, max, windowMs: 15 * 60_000 });
  if (!result.allowed) throw new CustomerAuthError(`Too many attempts. Please try again in ${Math.ceil(result.retryAfterSeconds / 60)} minute(s).`);
}

/** Starts a signed-in session for the browser. */
async function startSession(customerId: string): Promise<void> {
  const meta = await requestMeta();
  const token = newToken();
  await CustomerSession.create({ customer: customerId, token_hash: hashToken(token), ip: meta.ip, user_agent: meta.userAgent, expires_at: new Date(Date.now() + SESSION_DAYS * 86400_000) });
  await Customer.updateOne({ _id: customerId }, { $set: { last_login_at: new Date(), failed_logins: 0, locked_until: null } });
  const api = apiIdentity();
  if (api) {
    api.issuedToken = token;
    api.token = token;
    return;
  }
  const store = await cookies();
  store.set(CUSTOMER_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: getEnv().APP_URL.startsWith("https://"), path: "/", maxAge: SESSION_DAYS * 86400 });
}

export interface CurrentCustomer {
  id: string;
  name: string;
  email: string;
  phone: string;
}

/** The signed-in customer of this request, or null. */
export const currentCustomer = cache(async (): Promise<CurrentCustomer | null> => {
  const api = apiIdentity();
  const token = api ? api.token : (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  await connectDb();
  const session = await CustomerSession.findOne({ token_hash: hashToken(token), expires_at: { $gt: new Date() } }).select("customer").lean();
  if (!session) return null;
  const customer = await Customer.findOne({ _id: session.customer, deleted_at: null, status: "active" }).select("name email phone").lean();
  return customer ? { id: String(customer._id), name: customer.name, email: customer.email ?? "", phone: customer.phone } : null;
});

/** Signs the customer out everywhere except this browser or app (after a password change). */
export async function signOutOtherSessions(customerId: string): Promise<void> {
  const api = apiIdentity();
  const token = api ? api.token : (await cookies()).get(CUSTOMER_COOKIE)?.value;
  await connectDb();
  await CustomerSession.deleteMany({ customer: customerId, ...(token ? { token_hash: { $ne: hashToken(token) } } : {}) });
}

export async function signOutCustomer(): Promise<void> {
  const api = apiIdentity();
  if (api) {
    if (api.token) await connectDb().then(() => CustomerSession.deleteOne({ token_hash: hashToken(api.token) }));
    api.token = "";
    api.clearedToken = true;
    return;
  }
  const store = await cookies();
  const token = store.get(CUSTOMER_COOKIE)?.value;
  store.delete(CUSTOMER_COOKIE);
  if (!token) return;
  await connectDb();
  await CustomerSession.deleteOne({ token_hash: hashToken(token) });
}

async function logAttempt(customer: { _id: unknown } | null, who: string, success: boolean, reason: string) {
  const meta = await requestMeta();
  await LoginLog.create({ admin: null, customer: customer ? String(customer._id) : null, kind: "customer", email: who, success, reason, ip: meta.ip, user_agent: meta.userAgent }).catch(() => {});
}

const emailOk = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

function deriveNameFromLogin(who: string, method: AuthMethod): string {
  if (method === "mobile_otp") {
    const digits = who.replace(/\D/g, "");
    return digits.length >= 4 ? `Customer ${digits.slice(-4)}` : "Customer";
  }
  const localPart = who.split("@")[0] ?? "";
  const cleaned = localPart
    .replace(/[._-]+/g, " ")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim()
    .replace(/\s+/g, " ");
  if (!cleaned) return "Customer";
  return cleaned
    .split(" ")
    .slice(0, 4)
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : ""))
    .join(" ")
    .slice(0, 120);
}

/** Create an account. Email and password stores ask for a password; code stores send a code. */
export async function registerCustomer(input: { name: string; email: string; phone: string; password: string; marketing: boolean; extra?: unknown }): Promise<{ next: "signed_in" | "code"; who?: string }> {
  const method = await authMethod();
  const meta = await requestMeta();
  await limited("customer-register", meta.ip, 10);
  const name = input.name.trim().slice(0, 120);
  const email = input.email.trim().toLowerCase().slice(0, 150);
  const phone = input.phone.trim() ? normalizePhone(input.phone) : "";
  if (!name) throw new CustomerAuthError("Please enter your name.");
  if (method !== "mobile_otp" && !emailOk(email)) throw new CustomerAuthError("Please enter a valid email address.");
  if (method === "mobile_otp" && !phone) throw new CustomerAuthError("Enter your mobile number with the country code, e.g. +919812345678.");
  if (input.phone.trim() && phone === null) throw new CustomerAuthError("Enter your mobile number with the country code, e.g. +919812345678.");
  if (method === "email_password" && input.password.length < 8) throw new CustomerAuthError("Use a password of at least 8 characters.");
  // Extra fields of Settings → Customer Register Form, checked the same way for the website and the API.
  const checked = validateExtra(await getRegisterFields(), input.extra);
  if ("error" in checked) throw new CustomerAuthError(checked.error);
  await connectDb();
  if (email && (await Customer.exists({ email, deleted_at: null }))) throw new CustomerAuthError("This email is already registered. Please sign in instead.");
  if (phone && (await Customer.exists({ phone, deleted_at: null }))) throw new CustomerAuthError("This mobile number is already registered. Please sign in instead.");
  const customer = await Customer.create({
    name,
    email: email || null,
    phone: phone || "",
    password_hash: method === "email_password" ? await hashPassword(input.password) : "",
    marketing_opt_in: input.marketing,
    extra: checked.values,
  });
  if (method === "email_password") {
    await startSession(String(customer._id));
    await logAttempt(customer, email, true, "registered");
    return { next: "signed_in" };
  }
  await sendCode(customer, method);
  return { next: "code", who: method === "mobile_otp" ? phone || "" : email };
}

const codeHash = (customerId: string, code: string) => createHmac("sha256", getEnv().JWT_SECRET).update(`customer-code:${customerId}:${code}`).digest("hex");

async function sendCode(customer: { _id: unknown; name: string; email?: string | null; phone?: string | null }, method: AuthMethod) {
  const localEnv = await isLocalAuthEnvironment();
  const code = localEnv ? getAuthOtpCode() : String(randomInt(100000, 1000000));
  await Customer.updateOne({ _id: customer._id }, { $set: { login_code_hash: codeHash(String(customer._id), code), login_code_expires: new Date(Date.now() + CODE_MINUTES * 60_000), login_code_attempts: 0 } });
  const site = await getSite();
  const siteName = site?.name ?? "Store";
  const customerName = customer.name || "Customer";
  const dispatch = async () => {
    if (method === "mobile_otp" && customer.phone) {
      await sendSms(customer.phone, `${code} is your ${siteName} sign-in code. It is valid for ${CODE_MINUTES} minutes.`);
    } else if (customer.email) {
      const sent = await sendMail({
        to: customer.email,
        subject: `${code} is your ${siteName} sign-in code`,
        text: `Hello ${customerName},\n\nYour sign-in code for ${siteName} is: ${code}\n\nIt is valid for ${CODE_MINUTES} minutes. Never share it with anyone. If you did not try to sign in, you can ignore this email.`,
        html: [
          `<p style="margin:0 0 14px">Hello <strong>${escapeMailHtml(customerName)}</strong>,</p>`,
          `<p style="margin:0 0 16px">Use this 6-digit verification code to sign in to <strong>${escapeMailHtml(siteName)}</strong>:</p>`,
          `<div style="margin:18px 0;padding:14px 20px;border-radius:10px;background:#f4f7ff;border:1px solid #dbe4ff;text-align:center">`,
          `<span style="font-size:28px;font-weight:800;letter-spacing:8px;color:#061e5c;font-family:'Courier New',monospace">${escapeMailHtml(code)}</span>`,
          `</div>`,
          `<p style="margin:0 0 10px;color:#4b5563;font-size:13px">This code expires in <strong>${CODE_MINUTES} minutes</strong>. Never share it with anyone.</p>`,
          `<p style="margin:0;color:#6b7280;font-size:12px">If you did not request this code, you can safely ignore this email.</p>`,
        ].join(""),
        templateName: "Customer Sign-In OTP",
        template: {
          type: "customer_otp",
          vars: {
            name: customerName,
            email: customer.email,
            code,
            minutes: String(CODE_MINUTES),
            site_name: siteName,
          },
        },
        source: "Customer sign-in code",
      });
      if (!sent && !localEnv) {
        throw new CustomerAuthError("Verification email could not be sent right now. Please try again later.");
      }
    }
  };
  if (localEnv) {
    await dispatch().catch(() => {});
  } else {
    await dispatch();
  }
}

async function findByLogin(who: string, method: AuthMethod) {
  await connectDb();
  const value = who.trim();
  if (method === "mobile_otp" || !value.includes("@")) {
    const phone = normalizePhone(value);
    return phone ? Customer.findOne({ phone, deleted_at: null }) : null;
  }
  return Customer.findOne({ email: value.toLowerCase(), deleted_at: null });
}

function assertUsable(customer: { status: string; locked_until?: Date | null }) {
  if (customer.status !== "active") throw new CustomerAuthError("This account cannot sign in. Please contact the store.");
  if (customer.locked_until && customer.locked_until > new Date()) throw new CustomerAuthError(`Too many wrong attempts. Please try again in ${Math.ceil((customer.locked_until.getTime() - Date.now()) / 60_000)} minute(s).`);
}

async function failed(customer: { _id: unknown; failed_logins?: number }, who: string, reason: string) {
  const fails = (customer.failed_logins ?? 0) + 1;
  await Customer.updateOne({ _id: customer._id }, { $set: { failed_logins: fails >= MAX_FAILS ? 0 : fails, ...(fails >= MAX_FAILS ? { locked_until: new Date(Date.now() + LOCK_MINUTES * 60_000) } : {}) } });
  await logAttempt(customer, who, false, reason);
}

/** Email and password sign-in. One message for every failure, so it never tells which accounts exist. */
export async function signInWithPassword(who: string, password: string): Promise<void> {
  const meta = await requestMeta();
  await limited("customer-login-ip", meta.ip, 30);
  await limited("customer-login", who.toLowerCase(), 10);
  const customer = await findByLogin(who, "email_password");
  const wrong = new CustomerAuthError("The email or password is incorrect.");
  if (!customer) {
    await verifyPassword(password, undefined); // same time either way
    throw wrong;
  }
  assertUsable(customer);
  if (!customer.password_hash || !(await verifyPassword(password, customer.password_hash))) {
    await failed(customer, who, "bad_credentials");
    throw wrong;
  }
  await startSession(String(customer._id));
  await logAttempt(customer, who, true, "password");
}

/** Code sign-in / auto-register, step 1. First-time customers are automatically created cleanly. */
export async function requestCode(who: string): Promise<{ isNew: boolean }> {
  const method = await authMethod();
  const localEnv = await isLocalAuthEnvironment();
  const meta = await requestMeta();
  await limited("customer-code-ip", meta.ip, localEnv ? 120 : 10);

  const raw = who.trim();
  let email = "";
  let phone = "";
  if (method === "mobile_otp") {
    const normalized = normalizePhone(raw);
    if (!normalized) {
      throw new CustomerAuthError("Enter your mobile number with the country code, e.g. +919812345678.");
    }
    phone = normalized;
  } else {
    email = raw.toLowerCase().slice(0, 150);
    if (!emailOk(email)) {
      throw new CustomerAuthError("Please enter a valid email address.");
    }
  }

  await limited("customer-code", (phone || email).toLowerCase(), localEnv ? 60 : 5);
  let customer = await findByLogin(phone || email, method);
  let isNew = false;

  if (customer) {
    assertUsable(customer);
  } else {
    isNew = true;
    try {
      customer = await Customer.create({
        name: deriveNameFromLogin(method === "mobile_otp" ? phone : email, method),
        email: method === "mobile_otp" ? null : email,
        phone: method === "mobile_otp" ? phone : "",
        password_hash: "",
        marketing_opt_in: false,
        extra: {},
        created_by: "otp_pending",
      });
    } catch (error) {
      if ((error as { code?: number })?.code === 11000) {
        customer = await findByLogin(phone || email, method);
      } else {
        throw error;
      }
    }
    if (!customer) throw new CustomerAuthError("Could not start verification. Please try again.");
  }

  await sendCode(customer, method);
  return { isNew };
}

/** Code sign-in / auto-register, step 2. */
export async function verifyCode(who: string, code: string): Promise<void> {
  const method = await authMethod();
  const localEnv = await isLocalAuthEnvironment();
  const meta = await requestMeta();
  await limited("customer-code-verify", meta.ip, localEnv ? 120 : 20);
  const cleanCode = code.replace(/\s+/g, "").trim();
  const customer = await findByLogin(who, method);
  const wrong = new CustomerAuthError("This code is not correct. Please check it and try again.");
  if (!customer) throw wrong;
  assertUsable(customer);
  if (!customer.login_code_hash || !customer.login_code_expires || customer.login_code_expires < new Date()) throw new CustomerAuthError("This code has expired. Please ask for a new one.");
  if (!/^\d{6}$/.test(cleanCode) || !sameHash(codeHash(String(customer._id), cleanCode), customer.login_code_hash)) {
    const attempts = (customer.login_code_attempts ?? 0) + 1;
    await Customer.updateOne({ _id: customer._id }, { $set: attempts >= 5 ? { login_code_hash: "", login_code_attempts: 0 } : { login_code_attempts: attempts } });
    await failed(customer, who, "bad_code");
    throw attempts >= 5 ? new CustomerAuthError("Too many wrong codes. Please ask for a new one.") : wrong;
  }
  const wasPendingNew = customer.created_by === "otp_pending";
  await Customer.updateOne(
    { _id: customer._id },
    {
      $set: {
        login_code_hash: "",
        login_code_expires: null,
        login_code_attempts: 0,
        ...(wasPendingNew ? { created_by: "otp_auto" } : {}),
        ...(method === "email_otp" || !customer.email_verified_at ? { email_verified_at: new Date() } : {}),
      },
    },
  );
  await startSession(String(customer._id));
  await logAttempt(customer, who, true, wasPendingNew ? `${method}_register` : method);
  if (wasPendingNew) {
    void notify(
      "customer_registration",
      {
        subject: `New customer: ${customer.name}`,
        text: `${customer.name} (${customer.email || customer.phone}) joined via OTP.`,
        link: "/admin/customers",
      },
      { inbox: { module: "Customer", icon: "person-plus", href: "/admin/customers" } },
    );
  }
}

/** "Forgot password": emails a link valid for one hour (same answer for unknown emails). */
export async function requestPasswordReset(email: string): Promise<void> {
  const meta = await requestMeta();
  await limited("customer-reset-ip", meta.ip, 10);
  await limited("customer-reset", email.toLowerCase(), 3);
  await connectDb();
  const customer = await Customer.findOne({ email: email.trim().toLowerCase(), deleted_at: null, status: "active" });
  if (!customer) return;
  const token = newToken();
  customer.reset_token_hash = hashToken(token);
  customer.reset_expires = new Date(Date.now() + 3600_000);
  await customer.save();
  const [site, base] = await Promise.all([getSite(), getSiteUrl()]);
  const link = `${base}/account/reset-password?token=${token}`;
  await sendMail({
    to: customer.email!,
    subject: `Reset your ${site?.name ?? "store"} password`,
    text: `Hello ${customer.name},\n\nUse the button below to choose a new password. The link works for one hour.\n\nIf you did not ask for this, you can ignore this email.`,
    action: { label: "Choose a new password", url: link },
    source: "Customer password reset",
  });
}

export async function resetPassword(token: string, password: string): Promise<void> {
  if (password.length < 8) throw new CustomerAuthError("Use a password of at least 8 characters.");
  await limited("customer-reset-use", (await requestMeta()).ip, 10);
  await connectDb();
  const customer = await Customer.findOne({ reset_token_hash: hashToken(token), reset_expires: { $gt: new Date() }, deleted_at: null });
  if (!customer) throw new CustomerAuthError("This link has expired or was already used. Please ask for a new one.");
  customer.password_hash = await hashPassword(password);
  customer.reset_token_hash = "";
  customer.reset_expires = null;
  customer.failed_logins = 0;
  customer.locked_until = null;
  await customer.save();
  // Every other browser is signed out.
  await CustomerSession.deleteMany({ customer: customer._id });
  await startSession(String(customer._id));
}
