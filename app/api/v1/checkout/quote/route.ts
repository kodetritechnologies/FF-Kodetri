import { quoteAction } from "@/app/(site)/store-actions";
import { absolute, preflight } from "@/lib/api-v1/handler";
import { jsonBody, storeV1 } from "@/lib/api-v1/store";
import { fail, ok } from "@/lib/http/response";
import { paymentOptions } from "@/lib/store/orders";
import { walletBalance } from "@/lib/store/wallet";

const NAMES: Record<string, string> = { cod: "Cash on Delivery", stripe: "Card (Stripe)", razorpay: "UPI, cards, netbanking (Razorpay)", paypal: "PayPal", phonepe: "PhonePe" };

/** POST /api/v1/checkout/quote {country_id, state_id, donation?}: totals for the address (tax, shipping, coupon) and the ways to pay. */
export const POST = storeV1(
  async (request, _context, { customer }) => {
    const body = await jsonBody(request);
    const result = await quoteAction(String(body.country_id ?? ""), String(body.state_id ?? ""), body.donation);
    if (!result.ok) return fail(result.message);
    const options = await paymentOptions(result.quote.total);
    const wallet = await walletBalance(customer!.id);
    return ok({
      ...result.quote,
      lines: result.quote.lines.map((line) => ({ ...line, image: absolute(line.image) })),
      payments: [...(options.cod ? [{ id: "cod", name: NAMES.cod }] : []), ...options.online.map((id) => ({ id, name: NAMES[id] ?? id })), ...(wallet > 0 ? [{ id: "wallet", name: `Wallet (balance ${result.quote.currency.symbol}${wallet.toFixed(2)})`, enough: wallet + 0.001 >= result.quote.total }] : [])],
      codAdvance: options.codPrepay,
      online: options.online,
    });
  },
  { signedIn: true },
);

export const OPTIONS = preflight;
