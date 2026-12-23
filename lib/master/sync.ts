import "server-only";
import { clearSiteCache } from "@/lib/site";
import { Currency } from "@/models/Currency";
import { Language } from "@/models/Language";
import { Setting, type SiteSettings } from "@/models/Setting";

/**
 * The site settings keep a copy of the active languages and the default currency so pages
 * can read them in one lookup. Call this after languages or currencies change.
 */
export async function syncSiteFromMaster(): Promise<void> {
  const [languages, currency, setting] = await Promise.all([
    Language.find({ is_active: true }).sort({ name: 1 }).lean(),
    Currency.findOne({ is_default: true }).lean(),
    Setting.findOne({ key: "site" }).lean(),
  ]);
  if (!setting) return;

  const site = setting.value as SiteSettings;
  const next: SiteSettings = {
    ...site,
    languages: languages.map((l) => l.code),
    defaultLanguage: languages.find((l) => l.is_default)?.code ?? site.defaultLanguage,
    currency: currency
      ? { code: currency.code, symbol: currency.symbol, name: currency.name }
      : site.currency,
  };
  await Setting.updateOne({ key: "site" }, { $set: { value: next } });
  await clearSiteCache();
}
