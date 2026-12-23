import type { Metadata } from "next";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { PageTitle } from "@/components/site/page-title";
import { CartView } from "@/components/store/cart-view";
import { readCart } from "@/lib/store/cart";
import { currentCustomer } from "@/lib/store/customer-auth";
import { quote } from "@/lib/store/orders";
import { requireStore } from "@/lib/store/site";

export const metadata: Metadata = { title: "Your Cart", robots: { index: false, follow: true } };

async function CartContent() {
  await requireStore();
  const customer = await currentCustomer();
  const cart = await readCart();
  // Discount and shipping estimate; tax follows the address at checkout.
  const totals = cart.lines.length ? await quote({ customerId: customer?.id ?? null, countryId: "", stateId: "", coupon: cart.coupon }) : null;
  return (
    <>
      <PageTitle title="Your Cart" />
      <div className="container py-4">
        <CartView
          cart={cart}
          totals={totals ? { discount: totals.discount, coupon: totals.coupon, autoCoupons: totals.autoCoupons, couponMessage: totals.couponMessage, shipping: totals.shipping, needsShipping: totals.needsShipping } : null}
          signedIn={!!customer}
        />
      </div>
    </>
  );
}

export default function CartPage() {
  return (
    <BuiltinScope>
      <CartContent />
    </BuiltinScope>
  );
}
