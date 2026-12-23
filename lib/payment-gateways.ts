/** Gateways on Website Settings → Payment. Plain data shared by the screen and the server. */
export type PaymentGatewayId = "stripe" | "razorpay" | "phonepe" | "paytm" | "paypal" | "cod";

export interface PaymentField {
  key: string;
  label: string;
  placeholder: string;
  /** Stored encrypted and never sent back to the browser. */
  secret?: boolean;
  /** May stay empty when the gateway is switched on. */
  optional?: boolean;
  options?: Array<{ value: string; label: string }>;
}

export interface PaymentGatewayDef {
  id: PaymentGatewayId;
  name: string;
  /** Bootstrap Icons name, or a short coloured mark when there is no icon for the brand. */
  icon?: string;
  mark?: { text: string; color: string };
  button: string;
  /** Only offered when the site's currency is not INR (as on the reference screen). */
  notForInr?: boolean;
  fields: PaymentField[];
}

export const PAYMENT_GATEWAY_DEFS: PaymentGatewayDef[] = [
  {
    id: "stripe",
    name: "Stripe",
    icon: "stripe",
    button: "Save Stripe",
    notForInr: true,
    fields: [
      { key: "publicKey", label: "Public Key", placeholder: "Enter Public Key" },
      { key: "secretKey", label: "Secret Key", placeholder: "Enter Secret Key", secret: true },
      { key: "webhookSecret", label: "Webhook Signing Secret (optional)", placeholder: "whsec_…", secret: true, optional: true },
    ],
  },
  {
    id: "razorpay",
    name: "Razorpay",
    mark: { text: "R", color: "#0b72e7" },
    button: "Save Razorpay",
    fields: [
      { key: "key_id", label: "Key ID", placeholder: "Enter Key ID" },
      { key: "key_secret", label: "Key Secret", placeholder: "Enter Key Secret", secret: true },
      { key: "webhook_secret", label: "Webhook Secret (optional)", placeholder: "Enter Webhook Secret", secret: true, optional: true },
    ],
  },
  {
    id: "phonepe",
    name: "PhonePe",
    mark: { text: "P", color: "#5f259f" },
    button: "Save PhonePe",
    fields: [
      { key: "merchant_id", label: "Merchant ID", placeholder: "Enter Merchant ID" },
      { key: "salt_key", label: "Salt Key", placeholder: "Enter Salt Key", secret: true },
      { key: "salt_index", label: "Salt Index", placeholder: "1", optional: true },
      { key: "mode", label: "Mode", placeholder: "", options: [{ value: "sandbox", label: "Sandbox (testing)" }, { value: "live", label: "Live" }] },
    ],
  },
  {
    id: "paytm",
    name: "Paytm",
    mark: { text: "P", color: "#00baf2" },
    button: "Save Paytm",
    fields: [
      { key: "merchant_id", label: "Merchant ID", placeholder: "Enter Merchant ID" },
      {
        key: "merchant_key",
        label: "Merchant Key",
        placeholder: "Enter Merchant Key",
        secret: true,
      },
    ],
  },
  {
    id: "paypal",
    name: "PayPal",
    icon: "paypal",
    button: "Save PayPal",
    notForInr: true,
    fields: [
      { key: "client_id", label: "Client ID", placeholder: "Enter Client ID" },
      {
        key: "client_secret",
        label: "Client Secret",
        placeholder: "Enter Client Secret",
        secret: true,
      },
      { key: "mode", label: "Mode", placeholder: "", options: [{ value: "sandbox", label: "Sandbox (testing)" }, { value: "live", label: "Live" }] },
    ],
  },
  {
    id: "cod",
    name: "Cash On Delivery",
    button: "Save COD Setting",
    fields: [
      {
        key: "cod_prepayment_type",
        label: "Pre Order Confirmation Type",
        placeholder: "",
        options: [
          { value: "fixed", label: "Fixed" },
          { value: "percentage", label: "Percentage" },
        ],
      },
      {
        key: "cod_prepayment_amount",
        label: "Pre Order Confirmation Amount",
        placeholder: "Enter Amount",
      },
    ],
  },
];

export const paymentGatewayDef = (id: string) => PAYMENT_GATEWAY_DEFS.find((def) => def.id === id);

/** One gateway as the browser sees it. */
export interface PaymentGatewayView {
  enabled: boolean;
  values: Record<string, string>;
  savedSecrets: string[];
}
