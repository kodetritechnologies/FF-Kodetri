"use server";

import { revalidatePath } from "next/cache";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import {
  activateWebsiteSubscription,
  listWebsitePlans,
  markSubscriptionStatus,
  startWebsiteFreeTrialIfEligible,
  subscriptionCheckoutGateways,
} from "@/lib/platform/plans";
import { getSite, getSiteUrl } from "@/lib/site";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import {
  confirmPayment,
  ONLINE_GATEWAYS,
  PaymentError,
  startPayment,
  type OnlineGateway,
  type PayStart,
} from "@/lib/store/gateways";
import { WebsiteSubscription, type BillingCycle } from "@/models/WebsiteSubscription";

export type StartSubscriptionResult =
  | { ok: true; kind: "activated"; message: string }
  | { ok: true; kind: "payment"; subscriptionId: string; payment: PayStart }
  | { ok: false; message: string };

export async function startAdminPlanSubscriptionAction(input: {
  planId: string;
  billingCycle: BillingCycle;
  gateway?: string;
  startTrial?: boolean;
}): Promise<StartSubscriptionResult> {
  const actor = await authorize("Setting", "update");
  if (!actor) {
    return { ok: false, message: "You do not have permission to manage website plans." };
  }
  if (!/^[0-9a-f]{24}$/.test(input.planId)) {
    return { ok: false, message: "Invalid website plan selected." };
  }

  const cycle: BillingCycle = input.billingCycle === "yearly" ? "yearly" : "monthly";
  const [site, ctx] = await Promise.all([getSite(), resolveWebsiteContext().catch(() => null)]);
  const plans = await listWebsitePlans({
    activeOnly: true,
    websiteType: site?.type === "ecommerce" ? "ecommerce" : "informative",
  });
  const plan = plans.find((p) => p.id === input.planId);
  if (!plan) {
    return { ok: false, message: "This plan is no longer available." };
  }
  if (plan.isCustom) {
    return {
      ok: false,
      message: "Customised plans are configured on request. Please contact info@kodetri.com.",
    };
  }

  await connectDb();
  if (input.startTrial) {
    if (plan.trialDays <= 0) {
      return { ok: false, message: "This plan does not include a free trial." };
    }
    const granted = await startWebsiteFreeTrialIfEligible({
      websiteId: actor.websiteId,
      websiteName: site?.name ?? "Website",
      websiteSlug: ctx?.slug ?? "",
      adminId: actor.id,
      adminEmail: actor.email,
      websiteType: site?.type === "ecommerce" ? "ecommerce" : "informative",
      planId: plan.id,
    });
    if (!granted.ok) {
      return { ok: false, message: "Free trial has already been used for this website." };
    }
    revalidatePath("/admin/plans");
    revalidatePath("/super-admin/plans");
    return {
      ok: true,
      kind: "activated",
      message: `${granted.trialDays}-day free trial activated for ${plan.name}!`,
    };
  }

  const amount = cycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice;

  if (amount <= 0) {
    const sub = await WebsiteSubscription.create({
      website_id: actor.websiteId,
      website_name: site?.name ?? "Website",
      website_slug: ctx?.slug ?? "",
      admin_id: actor.id,
      admin_email: actor.email,
      plan_id: plan.id,
      plan_name: plan.name,
      billing_cycle: cycle,
      amount: 0,
      currency: plan.currency,
      gateway: "free",
      gateway_reference: `FREE-${Date.now().toString(36).toUpperCase()}`,
      status: "initiated",
    });
    await activateWebsiteSubscription(String(sub._id), {
      gateway: "free",
      reference: String(sub.gateway_reference),
      paidAmount: 0,
    });
    revalidatePath("/admin/plans");
    revalidatePath("/super-admin/plans");
    return { ok: true, kind: "activated", message: `${plan.name} (${cycle}) activated!` };
  }

  const gateways = await subscriptionCheckoutGateways();
  if (gateways.length === 0) {
    return {
      ok: false,
      message:
        "No online payment gateway is enabled in Super Admin yet. Please ask Super Admin to enable Razorpay, Stripe, PayPal, or PhonePe.",
    };
  }

  const chosenId = (input.gateway || gateways[0].id) as OnlineGateway;
  if (!(ONLINE_GATEWAYS as readonly string[]).includes(chosenId)) {
    return { ok: false, message: "Selected payment gateway is not supported." };
  }
  const chosen = gateways.find((g) => g.id === chosenId);
  if (!chosen) {
    return { ok: false, message: "Selected payment gateway is currently disabled." };
  }

  const origin = await getSiteUrl();
  const sub = await WebsiteSubscription.create({
    website_id: actor.websiteId,
    website_name: site?.name ?? "Website",
    website_slug: ctx?.slug ?? "",
    admin_id: actor.id,
    admin_email: actor.email,
    plan_id: plan.id,
    plan_name: plan.name,
    billing_cycle: cycle,
    amount,
    currency: plan.currency,
    gateway: chosen.id,
    status: "initiated",
  });

  const subId = String(sub._id);
  const subNumber = `SUB-${subId.slice(-8).toUpperCase()}`;

  try {
    const payment = await startPayment(chosen.id, chosen.config, {
      orderId: subId,
      number: subNumber,
      amount,
      currency: plan.currency,
      email: actor.email,
      name: actor.name,
      phone: "",
      returnUrl: `${origin}/admin/plans/return?order=${subId}`,
      itemLabel: `${plan.name} Plan (${cycle}) — ${site?.name ?? "Website"}`,
    });
    await WebsiteSubscription.updateOne(
      { _id: sub._id },
      { $set: { gateway_reference: payment.reference } },
    );
    return { ok: true, kind: "payment", subscriptionId: subId, payment };
  } catch (error) {
    const msg =
      error instanceof PaymentError
        ? error.message
        : "Could not start checkout with the selected payment gateway.";
    await markSubscriptionStatus(subId, "failed", msg);
    return { ok: false, message: msg };
  }
}

export async function verifyAdminPlanRazorpayAction(
  subscriptionId: string,
  response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string },
): Promise<{ ok: boolean; message?: string }> {
  const actor = await authorize("Setting", "update");
  if (!actor || !/^[0-9a-f]{24}$/.test(subscriptionId)) {
    return { ok: false, message: "Invalid subscription session." };
  }

  await connectDb();
  const sub = await WebsiteSubscription.findOne({
    _id: subscriptionId,
    website_id: actor.websiteId,
  }).lean();
  if (!sub) return { ok: false, message: "Subscription record not found." };

  const config = (await subscriptionCheckoutGateways()).find((g) => g.id === "razorpay");
  if (!config) return { ok: false, message: "Razorpay is currently disabled." };

  try {
    const check = await confirmPayment("razorpay", config.config, response);
    if (!check.paid) {
      await markSubscriptionStatus(subscriptionId, "failed", "Razorpay payment not verified.");
      return { ok: false, message: "Payment verification failed." };
    }
    const activated = await activateWebsiteSubscription(subscriptionId, {
      gateway: "razorpay",
      reference: check.reference,
      paidAmount: check.amount,
    });
    if (!activated) {
      return { ok: false, message: "Paid amount mismatch or invalid subscription." };
    }
    revalidatePath("/admin/plans");
    revalidatePath("/super-admin/plans");
    return { ok: true };
  } catch {
    return { ok: false, message: "Could not verify Razorpay payment." };
  }
}
