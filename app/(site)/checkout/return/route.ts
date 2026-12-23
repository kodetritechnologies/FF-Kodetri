import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { createLogger } from "@/lib/logger";
import { getSiteUrl } from "@/lib/site";
import { confirmPayment, enabledGateways, ONLINE_GATEWAYS, type OnlineGateway } from "@/lib/store/gateways";
import { markFailed, markPaid } from "@/lib/store/orders";
import { Order } from "@/models/Order";

const logger = createLogger("payments");

/** The buyer comes back from Stripe, PayPal or PhonePe: the payment is checked with the gateway. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const params = Object.fromEntries(url.searchParams.entries());
  const site = await getSiteUrl();
  const gateway = params.gateway as OnlineGateway;
  if (!/^[0-9a-f]{24}$/.test(params.order ?? "") || !(ONLINE_GATEWAYS as readonly string[]).includes(gateway)) return NextResponse.redirect(`${site}/account/orders`);
  await connectDb();
  const order = await Order.findById(params.order).select("number payments").lean();
  if (!order) return NextResponse.redirect(`${site}/account/orders`);
  const page = `${site}/account/orders/${encodeURIComponent(order.number)}?placed=1`;
  const pending = order.payments.filter((payment) => payment.gateway === gateway && payment.status === "initiated").at(-1);
  if (params.cancelled === "1") {
    if (pending?.reference) await markFailed(params.order, pending.reference, "Cancelled at the payment page");
    return NextResponse.redirect(`${page}&payment=cancelled`);
  }
  try {
    const config = (await enabledGateways()).find((item) => item.id === gateway);
    if (!config) throw new Error(`${gateway} is switched off`);
    const check = await confirmPayment(gateway, config, params);
    if (check.paid && (await markPaid(params.order, gateway, check.reference, check.amount))) return NextResponse.redirect(`${page}&paid=1`);
    if (pending?.reference) await markFailed(params.order, pending.reference, "Not paid");
  } catch (error) {
    logger.error("Payment return could not be checked", error);
  }
  return NextResponse.redirect(`${page}&payment=failed`);
}
