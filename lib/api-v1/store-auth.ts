import "server-only";
import { fail, ok } from "@/lib/http/response";
import { mergeGuestCart } from "@/lib/store/cart";
import { currentCustomer, CustomerAuthError } from "@/lib/store/customer-auth";
import type { ApiIdentity } from "@/lib/store/api-identity";
import { walletBalance } from "@/lib/store/wallet";

/** After a sign-in: the guest cart joins the customer's, and the app gets its token. */
export async function signedInAnswer(identity: ApiIdentity) {
  const customer = await currentCustomer();
  if (!customer) return fail("Please sign in again.", 401, "unauthorized");
  await mergeGuestCart(customer.id);
  return ok({ token: identity.issuedToken ?? identity.token, customer: { ...customer, wallet: await walletBalance(customer.id) } });
}

/** Sign-in mistakes become a 400 with the message; anything else is a real error. */
export function authFailure(error: unknown) {
  if (error instanceof CustomerAuthError) return fail(error.message, 400, "auth_failed");
  throw error;
}
