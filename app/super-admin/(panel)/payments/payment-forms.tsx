"use client";

import { PaymentGatewayGrid } from "@/components/payments/payment-gateway-grid";
import type { PaymentGatewayId, PaymentGatewayView } from "@/lib/payment-gateways";
import { saveSuperPaymentGatewayAction } from "../settings-actions";

export function SuperPaymentForms({
  gateways,
  views,
}: {
  gateways: PaymentGatewayId[];
  views: Record<PaymentGatewayId, PaymentGatewayView>;
}) {
  return (
    <PaymentGatewayGrid
      title=""
      gateways={gateways}
      views={views}
      onSave={saveSuperPaymentGatewayAction}
      banner={
        <div className="alert alert-info small mb-4">
          <i className="bi bi-credit-card me-2" aria-hidden="true" />
          Configure the payment gateways that collect fees for paid websites, plans, and
          platform subscriptions. Secret keys are encrypted at rest and never exposed in browser
          responses.
        </div>
      }
    />
  );
}
