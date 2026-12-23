import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";

/**
 * Who is calling the store through /api/v1 (the mobile app). The website keeps using cookies;
 * an app request carries its sign-in token in "Authorization: Bearer …" and its guest cart in
 * "x-cart-key", and gets new ones back the same way.
 */
export interface ApiIdentity {
  token: string;
  cartKey: string;
  /** A token issued during this request (sign-in), sent back to the app. */
  issuedToken?: string;
  /** Set to "" when the app should forget its token (sign-out). */
  clearedToken?: boolean;
  /** A guest cart key made during this request. */
  issuedCartKey?: string;
}

const storage = new AsyncLocalStorage<ApiIdentity>();

export const apiIdentity = (): ApiIdentity | undefined => storage.getStore();

export function readApiIdentity(request: Request): ApiIdentity {
  // Without x-api-key / access_key, the Bearer value is the API key itself, not a sign-in token.
  const keyApart = request.headers.has("x-api-key") || request.headers.has("access_key");
  const bearer = keyApart ? (/^Bearer\s+([\w-]{20,128})$/i.exec(request.headers.get("authorization") ?? "")?.[1] ?? "") : "";
  const cartKey = request.headers.get("x-cart-key") ?? "";
  return { token: bearer, cartKey: /^[\w-]{20,64}$/.test(cartKey) ? cartKey : "" };
}

export const runAsApi = <T>(identity: ApiIdentity, work: () => Promise<T>) => storage.run(identity, work);
