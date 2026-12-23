import { absolute, preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { ok } from "@/lib/http/response";
import { getSite } from "@/lib/site";
import { readCart } from "@/lib/store/cart";
import { authMethod } from "@/lib/store/customer-auth";
import { paymentOptions } from "@/lib/store/orders";
import { walletBalance } from "@/lib/store/wallet";
import { getWebsiteSettings } from "@/lib/website-settings";

const NAMES: Record<string, string> = { cod: "Cash on Delivery", stripe: "Card (Stripe)", razorpay: "UPI, cards, netbanking (Razorpay)", paypal: "PayPal", phonepe: "PhonePe", wallet: "Wallet" };

/** GET /api/v1/store: what the app needs to start: currency, sign-in method, payment methods, the signed-in customer, cart count. */
export const GET = storeV1(async (_request, _context, { customer }) => {
  const [site, method, cart, website] = await Promise.all([getSite(), authMethod(), readCart(), getWebsiteSettings()]);
  const options = await paymentOptions(cart.subtotal);
  const wallet = customer ? await walletBalance(customer.id) : 0;
  return ok({
    name: site?.name ?? "",
    currency: { code: site?.currency?.code ?? "", symbol: site?.currency?.symbol ?? "" },
    authMethod: method,
    payments: [...(options.cod ? [{ id: "cod", name: NAMES.cod }] : []), ...options.online.map((id) => ({ id, name: NAMES[id] ?? id })), ...(wallet > 0 ? [{ id: "wallet", name: NAMES.wallet }] : [])],
    codAdvance: options.codPrepay,
    customer: customer ? { ...customer, wallet } : null,
    cartCount: cart.count,
    logo: absolute(website.store_logo?.primary_logo || null),
  });
});

export const OPTIONS = preflight;
