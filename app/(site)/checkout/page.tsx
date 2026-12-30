import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BuiltinScope } from "@/components/site/builtin-scope";
import { PageTitle } from "@/components/site/page-title";
import { CheckoutView } from "@/components/store/checkout-view";
import { regionChildren } from "@/lib/api-v1/regions";
import { connectDb } from "@/lib/db";
import { readCart } from "@/lib/store/cart";
import { currentCustomer } from "@/lib/store/customer-auth";
import { paymentOptions } from "@/lib/store/orders";
import { requireStore } from "@/lib/store/site";
import { Customer } from "@/models/Customer";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const GATEWAY_NAMES: Record<string, string> = { stripe: "Card (Stripe)", razorpay: "UPI, cards, netbanking (Razorpay)", paypal: "PayPal", phonepe: "PhonePe" };

async function CheckoutContent() {
  await requireStore();
  const customer = await currentCustomer();
  if (!customer) redirect("/account/login?next=/checkout");
  const cart = await readCart();
  if (!cart.lines.length) redirect("/cart");
  await connectDb();
  const [doc, options, countries] = await Promise.all([
    Customer.findById(customer.id).select("addresses phone wallet_balance").lean(),
    paymentOptions(cart.subtotal),
    regionChildren(null),
  ]);
  const wallet = Math.round((doc?.wallet_balance ?? 0) * 100) / 100;
  return (
    <>
      <PageTitle title="Checkout" trail={[{ href: "/cart", label: "Cart" }]} />
      <div className="container py-4">
        <div className="site-checkout-bar">
          <div>
            Signed in as <strong>{customer.name}</strong>
            {customer.email || customer.phone ? (
              <span className="text-body-secondary"> ({customer.email || customer.phone})</span>
            ) : null}
          </div>
          <Link href="/cart" className="small text-decoration-none fw-semibold">
            ← Edit Cart ({cart.count})
          </Link>
        </div>
        <CheckoutView
          customer={{ name: customer.name, phone: doc?.phone ?? "" }}
          addresses={(doc?.addresses ?? []).map((row) => ({ id: String(row._id), label: `${row.name}, ${row.line1}, ${row.city} ${row.pincode}`, countryId: row.country_id ?? "", stateId: row.state_id ?? "", isDefault: row.is_default }))}
          methods={[...(options.cod ? [{ id: "cod", name: "Cash on Delivery" }] : []), ...options.online.map((id) => ({ id, name: GATEWAY_NAMES[id] ?? id })), ...(wallet > 0 ? [{ id: "wallet", name: `Wallet (balance ${cart.currency.symbol}${wallet.toFixed(2)})` }] : [])]}
          online={options.online.map((id) => ({ id, name: GATEWAY_NAMES[id] ?? id }))}
          codPrepay={options.codPrepay}
          symbol={cart.currency.symbol}
          initialCountries={countries.map((c) => ({ id: c.id, name: c.name }))}
        />
      </div>
    </>
  );
}

export default function CheckoutPage() {
  return (
    <BuiltinScope>
      <CheckoutContent />
    </BuiltinScope>
  );
}
