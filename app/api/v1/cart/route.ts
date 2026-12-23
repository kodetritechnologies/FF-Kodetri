import { absolute, preflight } from "@/lib/api-v1/handler";
import { storeV1 } from "@/lib/api-v1/store";
import { ok } from "@/lib/http/response";
import { readCart } from "@/lib/store/cart";
import { quote } from "@/lib/store/orders";

/** GET /api/v1/cart: lines with today's prices and stock, totals, coupon. */
export const GET = storeV1(async (_request, _context, { customer }) => {
  const cart = await readCart();
  const totals = cart.lines.length ? await quote({ customerId: customer?.id ?? null, countryId: "", stateId: "", coupon: cart.coupon }) : null;
  return ok({
    ...cart,
    lines: cart.lines.map((line) => ({ ...line, image: absolute(line.image) })),
    discount: totals?.discount ?? 0,
    couponLabel: totals?.coupon?.label ?? "",
    couponMessage: cart.coupon && !totals?.coupon ? (totals?.couponMessage ?? "") : "",
  });
});

export const OPTIONS = preflight;
