import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { PAYMENT_GATEWAY_DEFS } from "@/lib/payment-gateways";
import { paymentGatewayViews } from "@/lib/payments";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { PaymentForms } from "./payment-forms";

export const metadata: Metadata = { title: "Payment Gateway" };
export const dynamic = "force-dynamic";

export default async function PaymentPage() {
  const admin = await requirePermission("Setting", "view");
  const [site, views] = await Promise.all([getSite(), paymentGatewayViews()]);
  const currency = site?.currency?.code ?? "";
  // Stripe and PayPal are offered for sites that do not sell in rupees, as on the reference screen.
  const gateways = PAYMENT_GATEWAY_DEFS.filter(
    (def) => !def.notForInr || (/^[A-Z]{3}$/.test(currency) && currency !== "INR"),
  ).map((def) => def.id);
  return (
    <PaymentForms
      gateways={gateways}
      views={views}
      isStore={site?.type === "ecommerce"}
      readOnly={!can(admin.access, "Setting", "update")}
    />
  );
}
