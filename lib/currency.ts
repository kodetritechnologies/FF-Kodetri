import "server-only";
import { cache } from "react";
import { getSite } from "@/lib/site";
import { siteCached } from "@/lib/site/site-cache";
import { connectDb } from "@/lib/db";
import { Currency } from "@/models/Currency";

export interface CurrencyInfo {
  code: string;
  symbol: string;
  name: string;
}

const FALLBACK_CURRENCY: CurrencyInfo = { code: "USD", symbol: "$", name: "US Dollar" };

/** Returns the site's default currency from site settings or Master → Currency. */
export const getDefaultCurrency = cache(async (): Promise<CurrencyInfo> => {
  const site = await getSite();
  if (site?.currency?.code && site?.currency?.symbol) {
    return {
      code: site.currency.code,
      symbol: site.currency.symbol,
      name: site.currency.name || site.currency.code,
    };
  }
  return siteCached("currency:default", async () => {
    await connectDb();
    const doc =
      (await Currency.findOne({ is_default: true }).lean()) ??
      (await Currency.findOne({ is_active: true }).sort({ name: 1 }).lean());
    return doc
      ? { code: doc.code, symbol: doc.symbol, name: doc.name }
      : FALLBACK_CURRENCY;
  });
});

/** Lists all active currencies from Master → Currency, default first. */
export const listCurrencies = cache(async (): Promise<Array<CurrencyInfo & { isDefault: boolean }>> => {
  return siteCached("currency:active-list", async () => {
    await connectDb();
    const rows = await Currency.find({ is_active: true })
      .sort({ is_default: -1, name: 1 })
      .lean();
    return rows.map((row) => ({
      code: row.code,
      symbol: row.symbol,
      name: row.name,
      isDefault: Boolean(row.is_default),
    }));
  });
});

/** Maps currency code → display symbol using Master → Currency entries. */
export function currencySymbolMap(currencies: CurrencyInfo[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (const c of currencies) map[c.code] = c.symbol;
  return map;
}
