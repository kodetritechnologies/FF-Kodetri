import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { requireSuperAdmin } from "@/lib/platform/auth";
import {
  PLATFORM_PAYMENT_GATEWAY_IDS,
  platformPaymentGatewayViews,
} from "@/lib/platform/settings";
import { SuperPaymentForms } from "./payment-forms";

export const metadata: Metadata = { title: "Payment Gateways" };
export const dynamic = "force-dynamic";

export default async function SuperAdminPaymentsPage() {
  await requireSuperAdmin();
  const views = await platformPaymentGatewayViews();

  return (
    <>
      <PageHeader
        title="Payment Gateways"
        description="Enable and configure platform payment gateways for paid websites and subscriptions."
      />
      <SuperPaymentForms gateways={PLATFORM_PAYMENT_GATEWAY_IDS} views={views} />
    </>
  );
}
