import "server-only";
import { activeCredential } from "@/lib/credentials";
import { connectDb } from "@/lib/db";
import { enqueue } from "@/lib/jobs/queue";
import { createLogger } from "@/lib/logger";
import { getSite, getSiteUrl } from "@/lib/site";
import { Order } from "@/models/Order";
import { whatsappNumber } from "./channels";

const logger = createLogger("notify");

/**
 * An order update on WhatsApp to the customer, when "Send order updates to customers" is on
 * under Credentials Setting → WhatsApp Cloud API. Uses the order's phone number. Never throws.
 */
export async function whatsappCustomer(orderId: string, headline: string, text: string): Promise<void> {
  try {
    const config = await activeCredential("whatsapp");
    if (!config || config.customer_updates !== true) return;
    await connectDb();
    const order = await Order.findById(orderId).select("number phone shipping_address.phone billing.phone billing.name").lean();
    if (!order) return;
    const to = whatsappNumber(order.phone || order.shipping_address?.phone || order.billing?.phone || "", String(config.default_country_code ?? ""));
    if (!to) return;
    const [site, base] = await Promise.all([getSite(), getSiteUrl()]);
    const link = `${base}/account/orders/${encodeURIComponent(order.number)}`;
    const body = `${site?.name ?? "Your store"}: ${headline} (order #${order.number}).\n${text}\nView your order: ${link}`;
    await enqueue("notify.whatsapp", { to, body, audience: "customer" }, { label: `Order ${order.number}: WhatsApp to the customer` });
  } catch (error) {
    logger.error("Customer WhatsApp update failed", error);
  }
}
