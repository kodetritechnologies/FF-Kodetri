/** Website Setting (Store Setting on the reference screen): what each card stores. Plain data for both sides. */
export const LOGO_FIELDS = [
  { key: "favicon", label: "Favicon (Browser Tab Icon)" },
  { key: "primary_logo", label: "Primary Logo" },
  { key: "secondary_logo", label: "Secondary Logo" },
  { key: "header_logo_light", label: "Header Logo (Light)" },
  { key: "header_logo_dark", label: "Header Logo (Dark)" },
  { key: "footer_logo_light", label: "Footer Logo (Light)" },
  { key: "footer_logo_dark", label: "Footer Logo (Dark)" },
  { key: "admin_logo", label: "Admin Panel Logo" },
] as const;

export type LogoKey = (typeof LOGO_FIELDS)[number]["key"];

export const ORDER_NO_FORMATS = [
  { value: "YYMMDD0001", label: "YYMMDD0001 (Daily Reset)" },
  { value: "YYMM0001", label: "YYMM0001 (Monthly Reset)" },
  { value: "YY0001", label: "YY0001 (Yearly Reset)" },
  { value: "0001", label: "0001 (Global Counter)" },
];

export interface TaxRule {
  region: string;
  states: string[];
  percent: string;
  name: string;
}

export interface ShippingRange {
  min_price: string;
  max_price: string;
  price: string;
}

export interface WebsiteSettings {
  google_analytics: { view_id: string };
  facebook_pixel_id: { pixel_id: string };
  refund_policy: { allow_days: string };
  notifications: { order_emails: string[] };
  robots_data: { robotsdata: string };
  product_settings: { allow_comments: boolean };
  donations: { allow_donation: boolean };
  contact: { whatsapp_number: string };
  order_format: { order_custom_prefix: string; order_no_format: string };
  tax_rules: TaxRule[];
  auth_preference: { method: "mobile_otp" | "email_otp" | "email_password" | ""; provider: string };
  store_logo: Partial<Record<LogoKey, string>>;
  shipping: {
    shipping_type: "fixed" | "range";
    shipping_fixed_price: string;
    shipping_ranges: ShippingRange[];
  };
}

export const DEFAULT_WEBSITE_SETTINGS: WebsiteSettings = {
  google_analytics: { view_id: "" },
  facebook_pixel_id: { pixel_id: "" },
  refund_policy: { allow_days: "" },
  notifications: { order_emails: [] },
  robots_data: { robotsdata: "" },
  product_settings: { allow_comments: false },
  donations: { allow_donation: false },
  contact: { whatsapp_number: "" },
  order_format: { order_custom_prefix: "", order_no_format: "YYMMDD0001" },
  tax_rules: [],
  auth_preference: { method: "", provider: "" },
  store_logo: {},
  shipping: { shipping_type: "fixed", shipping_fixed_price: "", shipping_ranges: [] },
};

/** Providers offered for each customer sign-in method, as on the reference screen. */
export const AUTH_PROVIDERS: Record<string, Array<{ value: string; label: string }>> = {
  mobile_otp: [
    { value: "twilio", label: "Twilio" },
    { value: "whatsapp_cloud_api", label: "WhatsApp Cloud API" },
  ],
  email_otp: [
    { value: "smtp", label: "SMTP" },
    { value: "twilio", label: "Twilio" },
  ],
  email_password: [{ value: "smtp", label: "SMTP" }],
};

export type WebsiteCard = keyof WebsiteSettings | "website_type" | "search_console";
