import "server-only";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { Setting } from "@/models/Setting";
import { type PaymentGatewayId, type PaymentGatewayView } from "./payment-gateways";
import {
  buildPaymentGatewayViews,
  normalizeStoredGateways,
  type StoredGateway,
} from "./payments-helpers";

const KEY = "payments";

export type { StoredGateway };

export async function getStoredGateways(): Promise<Record<PaymentGatewayId, StoredGateway>> {
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean();
  return normalizeStoredGateways(doc?.value);
}

export async function saveGateway(id: PaymentGatewayId, gateway: StoredGateway): Promise<void> {
  const all = await getStoredGateways();
  all[id] = gateway;
  await saveSetting(KEY, all);
}

/** What the Payment screen may show: no secrets, only whether each one is saved. */
export async function paymentGatewayViews(): Promise<Record<PaymentGatewayId, PaymentGatewayView>> {
  return buildPaymentGatewayViews(await getStoredGateways());
}
