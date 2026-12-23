import "server-only";
import { fail, ok } from "@/lib/http/response";
import { absolute, v1 } from "./handler";
import { readApiIdentity, runAsApi, type ApiIdentity } from "@/lib/store/api-identity";
import { currentCustomer, type CurrentCustomer } from "@/lib/store/customer-auth";
import type { ShopCard } from "@/lib/store/catalog";
import { isStore } from "@/lib/store/site";

/**
 * A store endpoint for the app: needs the API key, works only when the website is a store,
 * and runs as the app's customer (Bearer token) and guest cart (x-cart-key). New ones are
 * sent back in the "x-auth-token" and "x-cart-key" headers (and in the body for sign-in).
 */
export function storeV1<Ctx>(handler: (request: Request, context: Ctx, who: { identity: ApiIdentity; customer: CurrentCustomer | null }) => Promise<Response>, options: { signedIn?: boolean; perMinute?: number } = {}) {
  return v1<Ctx>(async (request, context) => {
    if (!(await isStore())) return fail("The store is switched off on this website.", 404, "store_off");
    const identity = readApiIdentity(request);
    return runAsApi(identity, async () => {
      const customer = await currentCustomer();
      if (options.signedIn && !customer) return fail("Please sign in.", 401, "unauthorized");
      const response = await handler(request, context, { identity, customer });
      if (identity.issuedToken) response.headers.set("x-auth-token", identity.issuedToken);
      if (identity.clearedToken) response.headers.set("x-auth-token", "");
      if (identity.issuedCartKey !== undefined) response.headers.set("x-cart-key", identity.issuedCartKey);
      return response;
    });
  }, { perMinute: options.perMinute });
}

/** The body as an object (JSON), or {} when it is not JSON. */
export async function jsonBody(request: Request): Promise<Record<string, unknown>> {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** A storefront action's { ok, message } answer as an API answer. */
export function done(result: { ok: boolean; message: string } & Record<string, unknown>, status = 400) {
  const { ok: success, message, ...rest } = result;
  return success ? ok({ message, ...rest }) : fail(message, status);
}

export const card = (item: ShopCard) => ({ ...item, image: absolute(item.image) });
