import "server-only";
import {
  PAYMENT_GATEWAY_DEFS,
  type PaymentGatewayDef,
  type PaymentGatewayId,
  type PaymentGatewayView,
} from "./payment-gateways";
import { decryptSecret, encryptSecret } from "./security/crypto";
import { plainText } from "./security/sanitize";

export interface StoredGateway {
  enabled: boolean;
  /** Plain fields. */
  values: Record<string, string>;
  /** Secret fields, encrypted. */
  secrets: Record<string, string>;
}

const LEGACY_FIELDS: Partial<Record<PaymentGatewayId, [string, string]>> = {
  stripe: ["publicKey", "secretKey"],
  razorpay: ["key_id", "key_secret"],
  paypal: ["client_id", "client_secret"],
  phonepe: ["merchant_id", "salt_key"],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function readStoredGateway(id: PaymentGatewayId, raw: unknown): StoredGateway {
  const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const text = (input: unknown) =>
    input && typeof input === "object" && !Array.isArray(input)
      ? (Object.fromEntries(
          Object.entries(input).filter(([, value]) => typeof value === "string"),
        ) as Record<string, string>)
      : {};
  const stored: StoredGateway = {
    enabled: row.enabled === true,
    values: text(row.values),
    secrets: text(row.secrets),
  };
  const legacy = LEGACY_FIELDS[id];
  if (
    legacy &&
    !row.values &&
    (typeof row.publicKey === "string" || typeof row.secretEncrypted === "string")
  ) {
    stored.values[legacy[0]] = String(row.publicKey ?? "");
    if (row.secretEncrypted) stored.secrets[legacy[1]] = String(row.secretEncrypted);
  }
  return stored;
}

export function normalizeStoredGateways(
  raw: unknown,
): Record<PaymentGatewayId, StoredGateway> {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return Object.fromEntries(
    PAYMENT_GATEWAY_DEFS.map((def) => [def.id, readStoredGateway(def.id, value[def.id])]),
  ) as Record<PaymentGatewayId, StoredGateway>;
}

export function buildPaymentGatewayViews(
  all: Record<PaymentGatewayId, StoredGateway>,
): Record<PaymentGatewayId, PaymentGatewayView> {
  return Object.fromEntries(
    PAYMENT_GATEWAY_DEFS.map((def) => {
      const stored = all[def.id];
      const values: Record<string, string> = {};
      const savedSecrets: string[] = [];
      for (const field of def.fields) {
        if (field.secret) {
          values[field.key] = "";
          if (stored.secrets[field.key]) savedSecrets.push(field.key);
        } else {
          values[field.key] =
            stored.values[field.key] ?? (field.options ? field.options[0].value : "");
        }
      }
      return [def.id, { enabled: stored.enabled, values, savedSecrets }];
    }),
  ) as Record<PaymentGatewayId, PaymentGatewayView>;
}

export function decryptStoredGatewaySecrets(
  gateway: StoredGateway,
): Record<string, string> {
  const secrets: Record<string, string> = {};
  for (const [key, value] of Object.entries(gateway.secrets)) {
    try {
      secrets[key] = value ? decryptSecret(value) : "";
    } catch {
      secrets[key] = "";
    }
  }
  return secrets;
}

export function validateAndMergeGateway(
  def: PaymentGatewayDef,
  current: StoredGateway,
  input: unknown,
):
  | { ok: true; gateway: StoredGateway; isNew: boolean }
  | { ok: false; message: string; errors?: Record<string, string> } {
  if (!isRecord(input)) return { ok: false, message: "Nothing to save." };
  const enabled = input.enable === true;
  const typed = isRecord(input.values) ? input.values : {};

  const values: Record<string, string> = {};
  const secrets: Record<string, string> = {};
  const errors: Record<string, string> = {};

  for (const field of def.fields) {
    const text = String(typed[field.key] ?? "").trim();
    if (text.length > 500 || /[\r\n]/.test(text)) {
      errors[field.key] = "This does not look right.";
      continue;
    }
    if (field.secret) {
      secrets[field.key] = text ? encryptSecret(text) : (current.secrets[field.key] ?? "");
      if (enabled && !field.optional && !secrets[field.key]) {
        errors[field.key] = `Enter the ${field.label.toLowerCase()} to switch ${def.name} on.`;
      }
    } else if (field.options) {
      values[field.key] = field.options.some((option) => option.value === text)
        ? text
        : field.options[0].value;
    } else {
      values[field.key] = plainText(text);
      if (enabled && def.id !== "cod" && !field.optional && !text) {
        errors[field.key] = `Enter the ${field.label.toLowerCase()} to switch ${def.name} on.`;
      }
    }
  }

  if (def.id === "cod") {
    const amount = values.cod_prepayment_amount;
    if (amount && !/^\d+(\.\d{1,2})?$/.test(amount)) {
      errors.cod_prepayment_amount = "Enter an amount, like 100 or 99.50.";
    } else if (amount && values.cod_prepayment_type === "percentage" && Number(amount) > 100) {
      errors.cod_prepayment_amount = "A percentage cannot be more than 100.";
    }
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }

  const isNew =
    !current.enabled &&
    Object.keys(current.values).length === 0 &&
    Object.keys(current.secrets).length === 0;
  return { ok: true, gateway: { enabled, values, secrets }, isNew };
}
