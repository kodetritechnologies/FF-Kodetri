/** Events the system sends notifications for. The label is used in messages and Mail Logs. */
export const NOTIFY_CHANNELS = [
  { key: "email", label: "Email" },
  { key: "sms", label: "SMS" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "telegram", label: "Telegram" },
] as const;

export type NotifyChannel = (typeof NOTIFY_CHANNELS)[number]["key"];

export const NOTIFY_EVENTS = [
  { key: "order_created", label: "Order Created", storeOnly: true, sent: true },
  { key: "order_cancelled", label: "Order Cancelled", storeOnly: true, sent: true },
  { key: "refund", label: "Refund", storeOnly: true, sent: true },
  { key: "form_submission", label: "New Form Submission", storeOnly: false, sent: true },
  { key: "support_ticket", label: "Support Ticket", storeOnly: false, sent: true },
  {
    key: "customer_registration",
    label: "New Customer Registration",
    storeOnly: true,
    sent: true,
  },
  { key: "daily_stats", label: "Daily stats", storeOnly: false, sent: true },
  { key: "bulk_product_update", label: "Bulk Product Update", storeOnly: true, sent: true },
  { key: "general", label: "General notifications", storeOnly: false, sent: false },
] as const;

export type NotifyEvent = (typeof NOTIFY_EVENTS)[number]["key"];
