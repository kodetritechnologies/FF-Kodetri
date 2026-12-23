import "server-only";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { Setting } from "@/models/Setting";
import {
  PAYMENT_GATEWAY_DEFS,
  type PaymentGatewayId,
  type PaymentGatewayView,
} from "./payment-gateways";

const KEY = "payments";

export interface StoredGateway {
  enabled: boolean;
  /** Plain fields. */
  values: Record<string, string>;
  /** Secret fields, encrypted. */
  secrets: Record<string, string>;
}

/**
 * The install wizard saves the older shape { enabled, publicKey, secretEncrypted }; this maps
 * it onto the gateway's own two fields.
 */
const LEGACY_FIELDS: Partial<Record<PaymentGatewayId, [string, string]>> = {
  stripe: ["publicKey", "secretKey"],
  razorpay: ["key_id", "key_secret"],
  paypal: ["client_id", "client_secret"],
  phonepe: ["merchant_id", "salt_key"],
};

function readGateway(id: PaymentGatewayId, raw: unknown): StoredGateway {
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

export async function getStoredGateways(): Promise<Record<PaymentGatewayId, StoredGateway>> {
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean();
  const value =
    doc?.value && typeof doc.value === "object" ? (doc.value as Record<string, unknown>) : {};
  return Object.fromEntries(
    PAYMENT_GATEWAY_DEFS.map((def) => [def.id, readGateway(def.id, value[def.id])]),
  ) as Record<PaymentGatewayId, StoredGateway>;
}

export async function saveGateway(id: PaymentGatewayId, gateway: StoredGateway): Promise<void> {
  const all = await getStoredGateways();
  all[id] = gateway;
  await saveSetting(KEY, all);
}

/** What the Payment screen may show: no secrets, only whether each one is saved. */
export async function paymentGatewayViews(): Promise<Record<PaymentGatewayId, PaymentGatewayView>> {
  const all = await getStoredGateways();
  return Object.fromEntries(
    PAYMENT_GATEWAY_DEFS.map((def) => {
      const stored = all[def.id];
      const values: Record<string, string> = {};
      const savedSecrets: string[] = [];
      for (const field of def.fields) {
        if (field.secret) {
          values[field.key] = "";
          if (stored.secrets[field.key]) savedSecrets.push(field.key);
        } else
          values[field.key] =
            stored.values[field.key] ?? (field.options ? field.options[0].value : "");
      }
      return [def.id, { enabled: stored.enabled, values, savedSecrets }];
    }),
  ) as Record<PaymentGatewayId, PaymentGatewayView>;
}
