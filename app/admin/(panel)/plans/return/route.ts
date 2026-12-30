import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import {
  activateWebsiteSubscription,
  markSubscriptionStatus,
  subscriptionCheckoutGateways,
} from "@/lib/platform/plans";
import { getSiteUrl } from "@/lib/site";
import { confirmPayment, ONLINE_GATEWAYS, type OnlineGateway } from "@/lib/store/gateways";
import { WebsiteSubscription } from "@/models/WebsiteSubscription";

const logger = createLogger("plan-payments");

/** Handles return redirects from Stripe, PayPal, or PhonePe after Website Plan checkout. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const params = Object.fromEntries(url.searchParams.entries());
  const siteUrl = await getSiteUrl();
  const basePage = `${siteUrl}/admin/plans`;

  const admin = await getCurrentAdmin();
  if (!admin) {
    return NextResponse.redirect(`${siteUrl}/admin/login?next=/admin/plans`);
  }

  const subId = params.order ?? "";
  const gateway = params.gateway as OnlineGateway;
  if (
    !/^[0-9a-f]{24}$/.test(subId) ||
    !(ONLINE_GATEWAYS as readonly string[]).includes(gateway)
  ) {
    return NextResponse.redirect(`${basePage}?payment=failed`);
  }

  await connectDb();
  const sub = await WebsiteSubscription.findOne({
    _id: subId,
    website_id: admin.websiteId,
  }).lean();
  if (!sub) return NextResponse.redirect(`${basePage}?payment=failed`);

  if (params.cancelled === "1") {
    await markSubscriptionStatus(subId, "cancelled", "Cancelled at payment gateway");
    return NextResponse.redirect(`${basePage}?payment=cancelled`);
  }

  try {
    const gw = (await subscriptionCheckoutGateways()).find((item) => item.id === gateway);
    if (!gw) throw new Error(`${gateway} is disabled in Super Admin`);
    const check = await confirmPayment(gateway, gw.config, params);
    if (
      check.paid &&
      (await activateWebsiteSubscription(subId, {
        gateway,
        reference: check.reference,
        paidAmount: check.amount,
      }))
    ) {
      return NextResponse.redirect(`${basePage}?paid=1`);
    }
    await markSubscriptionStatus(subId, "failed", "Payment not confirmed");
  } catch (error) {
    logger.error("Website plan payment confirmation failed", error);
    await markSubscriptionStatus(subId, "failed", (error as Error).message || "Verification error");
  }
  return NextResponse.redirect(`${basePage}?payment=failed`);
}
