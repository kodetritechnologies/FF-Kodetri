import "server-only";
import { createHash, createHmac, timingSafeEqual } from "crypto";
import { getSiteUrl } from "@/lib/site";
import { createLogger } from "@/lib/logger";
import { paymentGatewayDef, type PaymentGatewayId } from "@/lib/payment-gateways";
import { getStoredGateways } from "@/lib/payments";
import { decryptSecret } from "@/lib/security/crypto";
import { getSite } from "@/lib/site";

const logger = createLogger("payments");

/** Gateways a buyer can pay online with (Paytm is not offered: no supported checkout yet). */
export const ONLINE_GATEWAYS = ["stripe", "razorpay", "paypal", "phonepe"] as const;
export type OnlineGateway = (typeof ONLINE_GATEWAYS)[number];

export class PaymentError extends Error {}

export interface GatewayConfig {
  id: PaymentGatewayId;
  values: Record<string, string>;
  secrets: Record<string, string>;
}

/** Switched-on gateways with their keys (secrets decrypted, server side only). */
export async function enabledGateways(): Promise<GatewayConfig[]> {
  const stored = await getStoredGateways();
  const inr = ((await getSite())?.currency?.code ?? "").toUpperCase() === "INR";
  const list: GatewayConfig[] = [];
  for (const [id, gateway] of Object.entries(stored) as Array<[PaymentGatewayId, (typeof stored)[PaymentGatewayId]]>) {
    const def = paymentGatewayDef(id);
    if (!def || !gateway.enabled || (def.notForInr && inr)) continue;
    const secrets: Record<string, string> = {};
    for (const [key, value] of Object.entries(gateway.secrets)) {
      try {
        secrets[key] = value ? decryptSecret(value) : "";
      } catch {
        secrets[key] = "";
      }
    }
    list.push({ id, values: gateway.values, secrets });
  }
  return list;
}

/**
 * The gateway's API address. Outside production a test double can stand in for all of them
 * (STORE_PAYMENT_TEST_BASE), so checkouts can be tested without real money.
 */
function apiBase(gateway: OnlineGateway, config: GatewayConfig): string {
  const test = process.env.NODE_ENV !== "production" ? process.env.STORE_PAYMENT_TEST_BASE : "";
  if (test) return `${test.replace(/\/+$/, "")}/${gateway}`;
  const live = config.values.mode === "live";
  if (gateway === "stripe") return "https://api.stripe.com";
  if (gateway === "razorpay") return "https://api.razorpay.com";
  if (gateway === "paypal") return live ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
  return live ? "https://api.phonepe.com/apis/hermes" : "https://api-preprod.phonepe.com/apis/pg-sandbox";
}

/** Amount in the currency's smallest unit (paise, cents). */
const minor = (amount: number) => Math.round(amount * 100);
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function call(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) });
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    logger.warn("Payment gateway refused a request", { url: url.replace(/\?.*$/, ""), status: response.status, body });
    const message = (body.error as { message?: string; description?: string } | undefined)?.message ?? (body.error as { description?: string } | undefined)?.description ?? (body.message as string | undefined);
    throw new PaymentError(`The payment provider answered: ${message ?? response.status}`);
  }
  return body;
}

export interface PayRequest {
  orderId: string;
  number: string;
  amount: number;
  currency: string;
  email: string;
  name: string;
  phone: string;
  /** Optional custom return URL (without `&gateway=...`); defaults to storefront `/checkout/return`. */
  returnUrl?: string;
  /** Optional webhook callback URL override (for PhonePe); defaults to store webhook. */
  callbackUrl?: string;
  /** Optional line-item / order label; defaults to `Order ${number}`. */
  itemLabel?: string;
}

export type PayStart = { kind: "redirect"; url: string; reference: string } | { kind: "razorpay"; key: string; orderId: string; amount: number; currency: string; reference: string };

/** Starts a payment: a page at the gateway to send the buyer to (Razorpay opens its popup instead). */
export async function startPayment(gateway: OnlineGateway, config: GatewayConfig, request: PayRequest): Promise<PayStart> {
  const base = apiBase(gateway, config);
  const origin = await getSiteUrl();
  const baseReturn = request.returnUrl ?? `${origin}/checkout/return?order=${request.orderId}`;
  const back = `${baseReturn}${baseReturn.includes("?") ? "&" : "?"}gateway=${gateway}`;
  const label = request.itemLabel || `Order ${request.number}`;
  if (gateway === "stripe") {
    const form = new URLSearchParams({
      mode: "payment",
      success_url: `${back}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${back}&cancelled=1`,
      client_reference_id: request.orderId,
      customer_email: request.email,
      "metadata[order]": request.orderId,
      "line_items[0][quantity]": "1",
      "line_items[0][price_data][currency]": request.currency.toLowerCase(),
      "line_items[0][price_data][unit_amount]": String(minor(request.amount)),
      "line_items[0][price_data][product_data][name]": label,
    });
    const session = await call(`${base}/v1/checkout/sessions`, { method: "POST", headers: { Authorization: `Bearer ${config.secrets.secretKey}`, "Content-Type": "application/x-www-form-urlencoded" }, body: form });
    return { kind: "redirect", url: String(session.url), reference: String(session.id) };
  }
  if (gateway === "razorpay") {
    const order = await call(`${base}/v1/orders`, {
      method: "POST",
      headers: { Authorization: `Basic ${Buffer.from(`${config.values.key_id}:${config.secrets.key_secret}`).toString("base64")}`, "Content-Type": "application/json" },
      body: JSON.stringify({ amount: minor(request.amount), currency: request.currency.toUpperCase(), receipt: request.number, notes: { order: request.orderId, label } }),
    });
    return { kind: "razorpay", key: config.values.key_id, orderId: String(order.id), amount: minor(request.amount), currency: request.currency.toUpperCase(), reference: String(order.id) };
  }
  if (gateway === "paypal") {
    const token = await paypalToken(base, config);
    const order = await call(`${base}/v2/checkout/orders`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        intent: "CAPTURE",
        purchase_units: [{ reference_id: request.orderId, custom_id: request.orderId, description: label, amount: { currency_code: request.currency.toUpperCase(), value: request.amount.toFixed(2) } }],
        application_context: { return_url: back, cancel_url: `${back}&cancelled=1`, user_action: "PAY_NOW" },
      }),
    });
    const link = (order.links as Array<{ rel: string; href: string }> | undefined)?.find((item) => item.rel === "approve" || item.rel === "payer-action");
    if (!link) throw new PaymentError("PayPal did not return a payment page.");
    return { kind: "redirect", url: link.href, reference: String(order.id) };
  }
  // PhonePe: the payment request is signed with the salt key.
  const transaction = `${request.number.replace(/[^\w-]/g, "")}-${Date.now().toString(36)}`.slice(0, 35);
  const payload = Buffer.from(
    JSON.stringify({
      merchantId: config.values.merchant_id,
      merchantTransactionId: transaction,
      merchantUserId: `C${request.orderId.slice(-10)}`,
      amount: minor(request.amount),
      redirectUrl: `${back}&txn=${transaction}`,
      redirectMode: "REDIRECT",
      callbackUrl: request.callbackUrl ?? `${origin}/api/store/webhooks/phonepe`,
      mobileNumber: request.phone.replace(/\D/g, "").slice(-10) || undefined,
      paymentInstrument: { type: "PAY_PAGE" },
    }),
  ).toString("base64");
  const index = config.values.salt_index || "1";
  const verify = `${createHash("sha256").update(`${payload}/pg/v1/pay${config.secrets.salt_key}`).digest("hex")}###${index}`;
  const answer = await call(`${base}/pg/v1/pay`, { method: "POST", headers: { "Content-Type": "application/json", "X-VERIFY": verify }, body: JSON.stringify({ request: payload }) });
  const url = (answer.data as { instrumentResponse?: { redirectInfo?: { url?: string } } } | undefined)?.instrumentResponse?.redirectInfo?.url;
  if (!url) throw new PaymentError("PhonePe did not return a payment page.");
  return { kind: "redirect", url, reference: transaction };
}

async function paypalToken(base: string, config: GatewayConfig): Promise<string> {
  const answer = await call(`${base}/v1/oauth2/token`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${config.values.client_id}:${config.secrets.client_secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=client_credentials",
  });
  return String(answer.access_token);
}

export interface PayCheck {
  paid: boolean;
  /** What the gateway says was paid (major units). */
  amount: number;
  reference: string;
}

/**
 * Asks the gateway whether a payment really went through. A return to the website alone never
 * marks an order paid: the answer must come from the gateway (or carry its signature).
 */
export async function confirmPayment(gateway: OnlineGateway, config: GatewayConfig, input: Record<string, string>): Promise<PayCheck> {
  const base = apiBase(gateway, config);
  if (gateway === "stripe") {
    if (!/^cs_[\w]+$/.test(input.session_id ?? "")) throw new PaymentError("Missing payment session.");
    const session = await call(`${base}/v1/checkout/sessions/${input.session_id}`, { headers: { Authorization: `Bearer ${config.secrets.secretKey}` } });
    return { paid: session.payment_status === "paid" && session.client_reference_id === input.order, amount: Number(session.amount_total ?? 0) / 100, reference: String(session.id) };
  }
  if (gateway === "razorpay") {
    const { razorpay_order_id: orderId = "", razorpay_payment_id: paymentId = "", razorpay_signature: signature = "" } = input;
    const expected = createHmac("sha256", config.secrets.key_secret).update(`${orderId}|${paymentId}`).digest("hex");
    if (!orderId || !paymentId || !same(expected, signature)) return { paid: false, amount: 0, reference: orderId };
    const payment = await call(`${base}/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { Authorization: `Basic ${Buffer.from(`${config.values.key_id}:${config.secrets.key_secret}`).toString("base64")}` } });
    return { paid: (payment.status === "captured" || payment.status === "authorized") && payment.order_id === orderId, amount: Number(payment.amount ?? 0) / 100, reference: orderId };
  }
  if (gateway === "paypal") {
    if (!/^[A-Z0-9]{8,40}$/.test(input.token ?? "")) throw new PaymentError("Missing PayPal order.");
    const token = await paypalToken(base, config);
    const capture = await call(`${base}/v2/checkout/orders/${input.token}/capture`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
    const unit = (capture.purchase_units as Array<{ reference_id?: string; payments?: { captures?: Array<{ amount?: { value?: string } }> } }> | undefined)?.[0];
    return { paid: capture.status === "COMPLETED" && unit?.reference_id === input.order, amount: Number(unit?.payments?.captures?.[0]?.amount?.value ?? 0), reference: String(capture.id ?? input.token) };
  }
  const transaction = input.txn ?? "";
  if (!/^[\w-]{4,40}$/.test(transaction)) throw new PaymentError("Missing PhonePe transaction.");
  const path = `/pg/v1/status/${config.values.merchant_id}/${transaction}`;
  const verify = `${createHash("sha256").update(`${path}${config.secrets.salt_key}`).digest("hex")}###${config.values.salt_index || "1"}`;
  const status = await call(`${base}${path}`, { headers: { "Content-Type": "application/json", "X-VERIFY": verify, "X-MERCHANT-ID": config.values.merchant_id } });
  return { paid: status.code === "PAYMENT_SUCCESS", amount: Number((status.data as { amount?: number } | undefined)?.amount ?? 0) / 100, reference: transaction };
}

/** Stripe webhook: the signature over "timestamp.body" with the signing secret, at most 5 minutes old. */
export function verifyStripeSignature(raw: string, header: string, secret: string): boolean {
  const parts = Object.fromEntries(header.split(",").map((part) => part.split("=") as [string, string]));
  const stamp = Number(parts.t);
  if (!parts.t || !parts.v1 || !Number.isFinite(stamp) || Math.abs(Date.now() / 1000 - stamp) > 300) return false;
  return same(createHmac("sha256", secret).update(`${parts.t}.${raw}`).digest("hex"), parts.v1);
}

/** Razorpay webhook: HMAC of the raw body with the webhook secret. */
export function verifyRazorpaySignature(raw: string, header: string, secret: string): boolean {
  return !!header && same(createHmac("sha256", secret).update(raw).digest("hex"), header);
}
