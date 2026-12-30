import type { Metadata } from "next";
import { PageHeader } from "@/components/admin/page-header";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import {
  getWebsiteSubscriptionSummary,
  listWebsitePlans,
  subscriptionCheckoutGateways,
} from "@/lib/platform/plans";
import { getSite } from "@/lib/site";
import { AdminPlansView } from "./plans-client";

export const metadata: Metadata = { title: "Website Plans" };
export const dynamic = "force-dynamic";

export default async function AdminPlansPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const admin = await requirePermission("Setting", "view");
  const params = await searchParams;
  const [site, summary, gateways] = await Promise.all([
    getSite(),
    getWebsiteSubscriptionSummary(admin.websiteId),
    subscriptionCheckoutGateways(),
  ]);
  const plans = await listWebsitePlans({
    activeOnly: true,
    websiteType: site?.type === "ecommerce" ? "ecommerce" : "informative",
  });

  const paid = params.paid === "1";
  const paymentStatus = typeof params.payment === "string" ? params.payment : "";

  return (
    <>
      <PageHeader
        title="Website Plans & Billing"
        description="Switch between Monthly and Yearly billing cycles and manage your website plan."
      />

      {paid ? (
        <AutoDismissAlert
          className="alert alert-success py-2 px-3 small"
          durationMs={3000}
          clearUrlParams
          resetKey="paid-1"
        >
          Payment received and your website plan is now active!
        </AutoDismissAlert>
      ) : null}
      {paymentStatus === "cancelled" || paymentStatus === "failed" ? (
        <AutoDismissAlert
          className="alert alert-warning py-2 px-3 small"
          durationMs={3500}
          clearUrlParams
          resetKey={paymentStatus}
        >
          {paymentStatus === "cancelled"
            ? "Payment checkout was cancelled."
            : "Payment could not be completed. Please try again."}
        </AutoDismissAlert>
      ) : null}

      <AdminPlansView
        siteName={site?.name ?? "Your Website"}
        plans={plans}
        activeSub={summary.active}
        history={summary.history}
        gateways={gateways.map((g) => ({ id: g.id, name: g.name }))}
        readOnly={!can(admin.access, "Setting", "update")}
      />
    </>
  );
}
