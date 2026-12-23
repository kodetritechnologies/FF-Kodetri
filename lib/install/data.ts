export const LANGUAGES = [
  { code: "en", name: "English", direction: "ltr" },
  { code: "hi", name: "Hindi", direction: "ltr" },
  { code: "es", name: "Spanish", direction: "ltr" },
  { code: "fr", name: "French", direction: "ltr" },
  { code: "de", name: "German", direction: "ltr" },
  { code: "pt", name: "Portuguese", direction: "ltr" },
  { code: "it", name: "Italian", direction: "ltr" },
  { code: "ru", name: "Russian", direction: "ltr" },
  { code: "ja", name: "Japanese", direction: "ltr" },
  { code: "zh", name: "Chinese", direction: "ltr" },
  { code: "ar", name: "Arabic", direction: "rtl" },
  { code: "ur", name: "Urdu", direction: "rtl" },
  { code: "he", name: "Hebrew", direction: "rtl" },
] as const;

export const CURRENCIES = [
  { code: "USD", name: "US Dollar", symbol: "$" },
  { code: "EUR", name: "Euro", symbol: "€" },
  { code: "GBP", name: "British Pound", symbol: "£" },
  { code: "INR", name: "Indian Rupee", symbol: "₹" },
  { code: "AED", name: "UAE Dirham", symbol: "د.إ" },
  { code: "AUD", name: "Australian Dollar", symbol: "A$" },
  { code: "CAD", name: "Canadian Dollar", symbol: "C$" },
  { code: "SGD", name: "Singapore Dollar", symbol: "S$" },
  { code: "JPY", name: "Japanese Yen", symbol: "¥" },
  { code: "CNY", name: "Chinese Yuan", symbol: "¥" },
  { code: "SAR", name: "Saudi Riyal", symbol: "﷼" },
  { code: "ZAR", name: "South African Rand", symbol: "R" },
  { code: "BRL", name: "Brazilian Real", symbol: "R$" },
] as const;

export const PAYMENT_GATEWAYS = [
  { id: "stripe", name: "Stripe", publicLabel: "Publishable key", secretLabel: "Secret key" },
  { id: "razorpay", name: "Razorpay", publicLabel: "Key ID", secretLabel: "Key secret" },
  { id: "paypal", name: "PayPal", publicLabel: "Client ID", secretLabel: "Client secret" },
  { id: "phonepe", name: "PhonePe", publicLabel: "Merchant ID", secretLabel: "Salt key" },
] as const;

export type GatewayId = (typeof PAYMENT_GATEWAYS)[number]["id"];

/** Statuses the app relies on. Seeded at install so no screen or job finds them missing. */
export const DEFAULT_STATUSES = [
  { group: "content", slug: "draft", name: "Draft", color: "secondary" },
  { group: "content", slug: "coming-soon", name: "Coming Soon", color: "warning" },
  { group: "content", slug: "published", name: "Published", color: "success" },
  { group: "content", slug: "archived", name: "Archived", color: "secondary" },
  { group: "order", slug: "pending", name: "Pending", color: "warning" },
  { group: "order", slug: "processing", name: "Processing", color: "primary" },
  { group: "order", slug: "shipped", name: "Shipped", color: "info" },
  { group: "order", slug: "delivered", name: "Delivered", color: "success" },
  { group: "order", slug: "cancelled", name: "Cancelled", color: "danger" },
  { group: "order", slug: "refunded", name: "Refunded", color: "secondary" },
  { group: "inquiry", slug: "new", name: "New", color: "primary" },
  { group: "inquiry", slug: "in-progress", name: "In Progress", color: "warning" },
  { group: "inquiry", slug: "closed", name: "Closed", color: "success" },
] as const;
