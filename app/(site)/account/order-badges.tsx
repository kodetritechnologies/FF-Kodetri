const STATUS: Record<string, [string, string]> = {
  pending: ["Pending", "bg-warning text-dark"],
  confirmed: ["Confirmed", "bg-info text-dark"],
  processing: ["Processing", "bg-info text-dark"],
  shipped: ["Shipped", "bg-primary"],
  delivered: ["Delivered", "bg-success"],
  cancelled: ["Cancelled", "bg-secondary"],
  refunded: ["Refunded", "bg-dark"],
};
const PAYMENT: Record<string, [string, string]> = {
  unpaid: ["Unpaid", "bg-secondary-subtle text-secondary"],
  pending: ["Payment pending", "bg-warning-subtle text-warning-emphasis"],
  paid: ["Paid", "bg-success-subtle text-success"],
  partially_paid: ["Advance paid", "bg-success-subtle text-success"],
  failed: ["Payment failed", "bg-danger-subtle text-danger"],
  refunded: ["Refunded", "bg-dark-subtle text-dark"],
  partially_refunded: ["Partly refunded", "bg-dark-subtle text-dark"],
};

export function OrderBadges({ status, payment }: { status: string; payment: string }) {
  const [label, badge] = STATUS[status] ?? [status, "bg-secondary"];
  const [payLabel, payBadge] = PAYMENT[payment] ?? [payment, "bg-secondary"];
  return (
    <span className="d-inline-flex gap-1">
      <span className={`badge ${badge}`} data-testid="order-status">
        {label}
      </span>
      <span className={`badge ${payBadge}`} data-testid="payment-status">
        {payLabel}
      </span>
    </span>
  );
}
