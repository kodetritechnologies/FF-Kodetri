import { z } from "zod";
import { assertSameOrigin, getClientIp } from "@/lib/http/request";
import { fail, ok, route } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { addToCart, CartError, readCart, setCartQuantity } from "@/lib/store/cart";
import { currentCustomer } from "@/lib/store/customer-auth";
import { paymentOptions } from "@/lib/store/orders";
import { isStore } from "@/lib/store/site";

export const dynamic = "force-dynamic";

const postSchema = z.object({
  action: z.enum(["add", "set", "replace"]).default("add"),
  variantId: z.string().regex(/^[0-9a-f]{24}$/i, "Valid product variant ID is required."),
  quantity: z.coerce.number().int().min(0).max(999).default(1),
});

/** Returns current store cart, customer sign-in state, and enabled payment method availability. */
export const GET = route(async () => {
  const store = await isStore();
  if (!store) {
    return ok(
      { isStore: false, signedIn: false, customer: null, cart: null, paymentMethods: null },
      { headers: { "Cache-Control": "no-store" } },
    );
  }
  const [customer, cart] = await Promise.all([currentCustomer(), readCart()]);
  const paymentMethods = await paymentOptions(cart.subtotal);
  return ok(
    {
      isStore: true,
      signedIn: Boolean(customer),
      customer: customer ? { name: customer.name, email: customer.email } : null,
      cart,
      paymentMethods,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});

/** Updates the same-origin storefront cart cookie / DB cart for theme Add-to-Cart and Buy-Now buttons. */
export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  await enforceRateLimit({
    scope: "site-cart",
    identifier: getClientIp(request.headers),
    max: 120,
    windowMs: 60_000,
  });

  if (!(await isStore())) {
    return fail("Store checkout is switched off on this website.", 404, "store_off");
  }

  const body = await request.json().catch(() => ({}));
  const data = postSchema.parse(body);

  try {
    if (data.action === "set") {
      await setCartQuantity(data.variantId, data.quantity);
    } else if (data.action === "replace") {
      const existing = await readCart();
      const targetQty = Math.max(1, data.quantity);
      const hasLine = existing.lines.some((line) => line.variant === data.variantId);
      if (hasLine) {
        await setCartQuantity(data.variantId, targetQty);
      } else {
        await addToCart(data.variantId, targetQty);
      }
    } else {
      await addToCart(data.variantId, Math.max(1, data.quantity));
    }
  } catch (error) {
    if (error instanceof CartError) {
      return fail(error.message, 400, "cart_error");
    }
    throw error;
  }

  const [customer, cart] = await Promise.all([currentCustomer(), readCart()]);
  const paymentMethods = await paymentOptions(cart.subtotal);
  return ok(
    {
      isStore: true,
      signedIn: Boolean(customer),
      customer: customer ? { name: customer.name, email: customer.email } : null,
      cart,
      paymentMethods,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
});
