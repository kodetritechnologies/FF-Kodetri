import "server-only";
import { Types } from "mongoose";
import { cacheDeletePattern, cacheRemember } from "@/lib/cache";
import { connectDb } from "@/lib/db";
import { paymentGatewayDef, type PaymentGatewayId } from "@/lib/payment-gateways";
import { enabledPlatformGateways } from "@/lib/platform/settings";
import { ONLINE_GATEWAYS, type GatewayConfig, type OnlineGateway } from "@/lib/store/gateways";
import { PlatformCurrency } from "@/models/PlatformCurrency";
import { WebsitePlan, type PlanWebsiteType } from "@/models/WebsitePlan";
import {
  WebsiteSubscription,
  type BillingCycle,
  type SubscriptionStatus,
} from "@/models/WebsiteSubscription";

export interface WebsitePlanDTO {
  id: string;
  name: string;
  slug: string;
  tagline: string;
  badge: string;
  currency: string;
  currencySymbol: string;
  monthlyPrice: number;
  yearlyPrice: number;
  trialDays: number;
  websiteType: PlanWebsiteType;
  features: string[];
  isPopular: boolean;
  isCustom: boolean;
  isActive: boolean;
  sortOrder: number;
  yearlySavingsPercent: number;
}

export interface WebsiteSubscriptionDTO {
  id: string;
  websiteId: string;
  websiteName: string;
  websiteSlug: string;
  adminEmail: string;
  planId: string;
  planName: string;
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
  currencySymbol: string;
  gateway: string;
  gatewayReference: string;
  status: SubscriptionStatus;
  startedAt: string | null;
  expiresAt: string | null;
  paidAt: string | null;
  createdAt: string;
}

async function currencySymbolMap(): Promise<Map<string, string>> {
  const rows = await PlatformCurrency.find({}).select("code symbol").lean();
  const map = new Map<string, string>();
  for (const row of rows) {
    if (row.code && row.symbol) map.set(row.code.toUpperCase(), row.symbol);
  }
  return map;
}

export function resolveCurrencySymbol(code: string, map?: Map<string, string>): string {
  const upper = (code || "INR").toUpperCase();
  return (
    map?.get(upper) ??
    ({ INR: "₹", USD: "$", EUR: "€", GBP: "£", AED: "د.إ" }[upper] || `${upper} `)
  );
}

export function computeYearlySavingsPercent(monthlyPrice: number, yearlyPrice: number): number {
  const annualized = monthlyPrice * 12;
  if (annualized <= 0 || yearlyPrice >= annualized) return 0;
  return Math.round(((annualized - yearlyPrice) / annualized) * 100);
}

const gPlansCache = globalThis as typeof globalThis & { __websitePlansEpoch?: number };

export function getWebsitePlansCacheEpoch(): number {
  return gPlansCache.__websitePlansEpoch ?? 1;
}

export function invalidateWebsitePlansCache(): void {
  gPlansCache.__websitePlansEpoch = (gPlansCache.__websitePlansEpoch ?? 1) + 1;
  void cacheDeletePattern("plans:*", { global: true }).catch(() => {});
}

/** Lists Super Admin website plans filtered optionally by active state and website type (cached globally). */
export async function listWebsitePlans(options?: {
  activeOnly?: boolean;
  websiteType?: "informative" | "ecommerce";
}): Promise<WebsitePlanDTO[]> {
  const epoch = getWebsitePlansCacheEpoch();
  const activeKey = options?.activeOnly ? "1" : "0";
  const typeKey = options?.websiteType ?? "all";
  return cacheRemember(
    `plans:list:${epoch}:${activeKey}:${typeKey}`,
    600,
    async () => {
      await connectDb();
      const query: Record<string, unknown> = { deleted_at: null };
      if (options?.activeOnly) query.is_active = true;
      if (options?.websiteType) {
        query.website_type = { $in: ["all", options.websiteType] };
      }

      const [plans, symbols] = await Promise.all([
        WebsitePlan.find(query).sort({ sort_order: 1, monthly_price: 1, created_at: 1 }).lean(),
        currencySymbolMap(),
      ]);

      return plans.map((p) => {
        const monthly = Number(p.monthly_price) || 0;
        const yearly = Number(p.yearly_price) || 0;
        const code = (p.currency || "INR").toUpperCase();
        return {
          id: String(p._id),
          name: p.name,
          slug: p.slug,
          tagline: p.tagline || "",
          badge: p.badge || "",
          currency: code,
          currencySymbol: resolveCurrencySymbol(code, symbols),
          monthlyPrice: monthly,
          yearlyPrice: yearly,
          trialDays: Number(p.trial_days) || 0,
          websiteType: (p.website_type as PlanWebsiteType) || "all",
          features: Array.isArray(p.features) ? p.features : [],
          isPopular: Boolean(p.is_popular),
          isCustom: Boolean((p as { is_custom?: boolean }).is_custom),
          isActive: Boolean(p.is_active),
          sortOrder: Number(p.sort_order) || 0,
          yearlySavingsPercent: Boolean((p as { is_custom?: boolean }).is_custom)
            ? 0
            : computeYearlySavingsPercent(monthly, yearly),
        };
      });
    },
    ["plans"],
    { global: true },
  );
}

function toSubscriptionDTO(
  doc: {
    _id: unknown;
    website_id: unknown;
    website_name?: string;
    website_slug?: string;
    admin_email?: string;
    plan_id: unknown;
    plan_name: string;
    billing_cycle: string;
    amount: number;
    currency: string;
    gateway: string;
    gateway_reference?: string;
    status: string;
    started_at?: Date | null;
    expires_at?: Date | null;
    paid_at?: Date | null;
    created_at: Date;
  },
  symbols: Map<string, string>,
): WebsiteSubscriptionDTO {
  const code = (doc.currency || "INR").toUpperCase();
  return {
    id: String(doc._id),
    websiteId: String(doc.website_id),
    websiteName: doc.website_name || "",
    websiteSlug: doc.website_slug || "",
    adminEmail: doc.admin_email || "",
    planId: String(doc.plan_id),
    planName: doc.plan_name,
    billingCycle: doc.billing_cycle === "yearly" ? "yearly" : "monthly",
    amount: Number(doc.amount) || 0,
    currency: code,
    currencySymbol: resolveCurrencySymbol(code, symbols),
    gateway: doc.gateway,
    gatewayReference: doc.gateway_reference || "",
    status: doc.status as SubscriptionStatus,
    startedAt: doc.started_at ? doc.started_at.toISOString() : null,
    expiresAt: doc.expires_at ? doc.expires_at.toISOString() : null,
    paidAt: doc.paid_at ? doc.paid_at.toISOString() : null,
    createdAt: doc.created_at.toISOString(),
  };
}

/** Active subscription and recent subscription payments for one website. */
export async function getWebsiteSubscriptionSummary(websiteId: string): Promise<{
  active: WebsiteSubscriptionDTO | null;
  history: WebsiteSubscriptionDTO[];
}> {
  if (!Types.ObjectId.isValid(websiteId)) return { active: null, history: [] };
  await connectDb();
  const now = new Date();
  const [rows, symbols] = await Promise.all([
    WebsiteSubscription.find({ website_id: new Types.ObjectId(websiteId) })
      .sort({ created_at: -1 })
      .limit(15)
      .lean(),
    currencySymbolMap(),
  ]);

  const dtos = rows.map((row) => toSubscriptionDTO(row, symbols));
  const active =
    dtos.find(
      (sub) =>
        sub.status === "active" && (!sub.expiresAt || new Date(sub.expiresAt).getTime() > now.getTime()),
    ) ?? null;

  return { active, history: dtos };
}

/** Recent platform-wide website subscriptions for Super Admin reporting. */
export async function listRecentPlatformSubscriptions(
  limit = 30,
): Promise<WebsiteSubscriptionDTO[]> {
  await connectDb();
  const [rows, symbols] = await Promise.all([
    WebsiteSubscription.find({}).sort({ created_at: -1 }).limit(limit).lean(),
    currencySymbolMap(),
  ]);
  return rows.map((row) => toSubscriptionDTO(row, symbols));
}

/** Enabled online gateways configured in Super Admin that can process plan checkouts. */
export async function subscriptionCheckoutGateways(): Promise<
  Array<{ id: OnlineGateway; name: string; config: GatewayConfig }>
> {
  const enabled = await enabledPlatformGateways();
  const out: Array<{ id: OnlineGateway; name: string; config: GatewayConfig }> = [];
  for (const item of enabled) {
    if (!(ONLINE_GATEWAYS as readonly string[]).includes(item.id)) continue;
    const id = item.id as OnlineGateway;
    const def = paymentGatewayDef(id as PaymentGatewayId);
    out.push({
      id,
      name: def?.name ?? id,
      config: { id, values: item.values, secrets: item.secrets },
    });
  }
  return out;
}

/** Marks a subscription active after payment verification (idempotent) and expires previous active ones. */
export async function activateWebsiteSubscription(
  subscriptionId: string,
  options: { gateway: string; reference: string; paidAmount?: number },
): Promise<boolean> {
  if (!Types.ObjectId.isValid(subscriptionId)) return false;
  await connectDb();
  const sub = await WebsiteSubscription.findById(subscriptionId).lean();
  if (!sub) return false;
  if (sub.status === "active") return true;
  if (
    typeof options.paidAmount === "number" &&
    options.paidAmount + 0.01 < Number(sub.amount)
  ) {
    return false;
  }

  const now = new Date();
  const days = sub.billing_cycle === "yearly" ? 365 : 30;
  const expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  await WebsiteSubscription.updateMany(
    { website_id: sub.website_id, status: "active", _id: { $ne: sub._id } },
    { $set: { status: "expired" } },
  );

  await WebsiteSubscription.updateOne(
    { _id: sub._id },
    {
      $set: {
        status: "active",
        gateway: options.gateway,
        gateway_reference: options.reference,
        started_at: now,
        expires_at: expiresAt,
        paid_at: now,
      },
    },
  );
  return true;
}

/**
 * Grants a one-time free trial subscription for a newly created or eligible website
 * when a matching active plan has `trial_days > 0` and the website has no prior subscription.
 */
export async function startWebsiteFreeTrialIfEligible(input: {
  websiteId: string;
  websiteName?: string;
  websiteSlug?: string;
  adminId?: string | null;
  adminEmail?: string;
  websiteType: "informative" | "ecommerce";
  planId?: string;
}): Promise<{ ok: boolean; trialDays: number; planName?: string }> {
  if (!Types.ObjectId.isValid(input.websiteId)) return { ok: false, trialDays: 0 };
  await connectDb();
  const siteOid = new Types.ObjectId(input.websiteId);
  if (await WebsiteSubscription.exists({ website_id: siteOid })) {
    return { ok: false, trialDays: 0 };
  }

  const plan =
    input.planId && Types.ObjectId.isValid(input.planId)
      ? await WebsitePlan.findOne({
          _id: new Types.ObjectId(input.planId),
          deleted_at: null,
          is_active: true,
          is_custom: { $ne: true },
          trial_days: { $gt: 0 },
        }).lean()
      : await WebsitePlan.findOne({
          deleted_at: null,
          is_active: true,
          is_custom: { $ne: true },
          trial_days: { $gt: 0 },
          website_type: { $in: [input.websiteType, "all"] },
        })
          .sort({ website_type: -1, sort_order: 1 })
          .lean();

  if (!plan || Number(plan.trial_days) <= 0) return { ok: false, trialDays: 0 };

  const trialDays = Math.min(365, Math.max(1, Number(plan.trial_days)));
  const now = new Date();
  const expiresAt = new Date(now.getTime() + trialDays * 24 * 60 * 60 * 1000);

  await WebsiteSubscription.create({
    website_id: siteOid,
    website_name: input.websiteName ?? "",
    website_slug: input.websiteSlug ?? "",
    admin_id: input.adminId && Types.ObjectId.isValid(input.adminId) ? new Types.ObjectId(input.adminId) : null,
    admin_email: (input.adminEmail ?? "").trim().toLowerCase(),
    plan_id: plan._id,
    plan_name: plan.name,
    billing_cycle: "monthly",
    amount: 0,
    currency: (plan.currency || "INR").toUpperCase(),
    gateway: "trial",
    gateway_reference: `TRIAL-${trialDays}D-${Date.now().toString(36).toUpperCase()}`,
    status: "active",
    started_at: now,
    expires_at: expiresAt,
    paid_at: now,
    notes: `${trialDays}-day free trial`,
  });

  return { ok: true, trialDays, planName: plan.name };
}

export async function markSubscriptionStatus(
  subscriptionId: string,
  status: "failed" | "cancelled",
  notes = "",
): Promise<void> {
  if (!Types.ObjectId.isValid(subscriptionId)) return;
  await connectDb();
  await WebsiteSubscription.updateOne(
    { _id: new Types.ObjectId(subscriptionId), status: "initiated" },
    { $set: { status, ...(notes ? { notes } : {}) } },
  );
}
