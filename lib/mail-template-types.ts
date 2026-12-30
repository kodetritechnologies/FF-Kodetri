/** Template types offered on the Mail Templates screen. Plain data for both sides. */
export const DEFAULT_MAIL_TEMPLATE_TYPES = [
  "customer_otp",
  "order_confirmation",
  "order_shipped",
  "order_delivered",
  "welcome",
  "password_reset",
  "team_invitation",
  "newsletter",
  "promotional",
  "invoice",
  "abandoned_cart",
  "custom",
];

/** Types the system sends by itself, with the {{variables}} each one fills in. */
export const SYSTEM_MAIL_TYPES: Record<
  string,
  { label: string; variables: Record<string, string> }
> = {
  customer_otp: {
    label: "Sent when a customer signs in or registers with Email OTP",
    variables: {
      name: "Customer name",
      email: "Customer email address",
      code: "6-digit OTP code",
      minutes: "Minutes the code stays valid",
      site_name: "Store / website name",
    },
  },
  password_reset: {
    label: "Sent when an admin asks to reset their password",
    variables: {
      name: "First name",
      email: "Email address",
      link: "Reset link (works for 1 hour)",
      site_name: "Website name",
    },
  },
  team_invitation: {
    label: "Sent when you invite a team member",
    variables: {
      name: "First name",
      email: "Email address",
      link: "Invitation link",
      days: "Days the link works",
      site_name: "Website name",
    },
  },
};

export const typeLabel = (type: string) => type.replace(/_/g, " ");
export const isTypeName = (value: string) => /^[a-z][a-z0-9_]{1,59}$/.test(value);
