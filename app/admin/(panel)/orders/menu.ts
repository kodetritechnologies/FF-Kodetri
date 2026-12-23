export const ORDER_MENU = [
  { href: "/admin/orders/create", label: "Create Order", icon: "pencil" },
  { href: "/admin/orders", label: "All Orders", icon: "list" },
  { href: "/admin/orders/trash", label: "Trash Orders", icon: "trash" },
];

export const STATUS_BADGE: Record<string, string> = {
  pending: "bg-warning text-dark",
  confirmed: "bg-info text-dark",
  processing: "bg-info text-dark",
  shipped: "bg-primary",
  delivered: "bg-success",
  cancelled: "bg-secondary",
  refunded: "bg-dark",
};
export const PAYMENT_BADGE: Record<string, string> = {
  unpaid: "bg-secondary",
  pending: "bg-warning text-dark",
  paid: "bg-success",
  partially_paid: "bg-success-subtle text-success",
  failed: "bg-danger",
  refunded: "bg-dark",
  partially_refunded: "bg-dark-subtle text-dark",
};
export const PAYMENT_LABEL: Record<string, string> = { unpaid: "Unpaid", pending: "Pending", paid: "Paid", partially_paid: "Part paid", failed: "Failed", refunded: "Refunded", partially_refunded: "Part refunded" };
