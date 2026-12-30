"use client";

import { PaymentGatewayGrid } from "@/components/payments/payment-gateway-grid";
import type { PaymentGatewayId, PaymentGatewayView } from "@/lib/payment-gateways";
import { savePaymentGatewayAction } from "../actions";

export function PaymentForms({
  gateways,
  views,
  isStore,
  readOnly,
}: {
  gateways: PaymentGatewayId[];
  views: Record<PaymentGatewayId, PaymentGatewayView>;
  isStore: boolean;
  readOnly: boolean;
}) {
  return (
    <PaymentGatewayGrid
      gateways={gateways}
      views={views}
      readOnly={readOnly}
      onSave={savePaymentGatewayAction}
      banner={
        !isStore ? (
          <div className="alert alert-info small">
            Payments are used by the online store. Your website is set up as an informative website,
            so these are kept for later.
          </div>
        ) : null
      }
    />
  );
}
