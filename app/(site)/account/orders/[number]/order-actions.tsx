"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { retryPaymentAction, verifyRazorpayAction } from "@/app/(site)/store-actions";
import { cancelMyOrderAction } from "../../actions";

export function OrderActions({ number, canPay, canCancel }: { number: string; canPay: boolean; canCancel: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (!canPay && !canCancel) return null;
  return (
    <div className="d-flex flex-wrap gap-2 mt-3 align-items-center">
      {canPay ? (
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const result = await retryPaymentAction(number);
            if (!result.ok) {
              setBusy(false);
              setMessage(result.message);
              return;
            }
            if (result.payment.kind === "redirect") {
              window.location.href = result.payment.url;
              return;
            }
            const payment = result.payment;
            const script = document.createElement("script");
            script.src = "https://checkout.razorpay.com/v1/checkout.js";
            script.onload = () => {
              const Popup = (window as unknown as { Razorpay: new (options: Record<string, unknown>) => { open: () => void } }).Razorpay;
              new Popup({
                key: payment.key,
                order_id: payment.orderId,
                amount: payment.amount,
                currency: payment.currency,
                handler: async (response: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
                  const check = await verifyRazorpayAction(result.orderId, response);
                  setMessage(check.message);
                  router.refresh();
                },
              }).open();
              setBusy(false);
            };
            document.body.appendChild(script);
          }}
        >
          Pay Now
        </button>
      ) : null}
      {canCancel ? (
        <button
          type="button"
          className="btn btn-outline-danger"
          disabled={busy}
          onClick={async () => {
            if (!window.confirm("Cancel this order?")) return;
            setBusy(true);
            const result = await cancelMyOrderAction(number);
            setBusy(false);
            setMessage(result.message);
            router.refresh();
          }}
        >
          Cancel Order
        </button>
      ) : null}
      {message ? <span className="small" data-testid="order-action-message">{message}</span> : null}
    </div>
  );
}
