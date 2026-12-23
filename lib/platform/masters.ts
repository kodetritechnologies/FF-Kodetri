import "server-only";
import { connectDb } from "@/lib/db";
import { CURRENCIES, LANGUAGES } from "@/lib/install/data";
import { distinctValues } from "@/lib/master/common";
import { PlatformCurrency } from "@/models/PlatformCurrency";
import { PlatformLanguage } from "@/models/PlatformLanguage";
import { PlatformRegion } from "@/models/PlatformRegion";
import { PlatformTimezone } from "@/models/PlatformTimezone";
import { INDIA_COUNTRY_NAME, INDIA_STATES_CITIES, WORLD_COUNTRIES } from "./geo-seed";

export const DEFAULT_REGION_TYPES = ["country", "state", "province", "city", "district"] as const;

export const DEFAULT_TIMEZONES: ReadonlyArray<{ name: string; label: string; isDefault?: boolean }> = [
  { name: "Asia/Kolkata", label: "Asia/Kolkata (IST, UTC+05:30)", isDefault: false },
  { name: "UTC", label: "UTC — Coordinated Universal Time", isDefault: true },
];

export interface PlatformTimezoneItem {
  id: string;
  name: string;
  label: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface PlatformCurrencyItem {
  id: string;
  name: string;
  code: string;
  symbol: string;
  icon: string;
  isDefault: boolean;
  isActive: boolean;
}

export interface PlatformLanguageItem {
  id: string;
  name: string;
  code: string;
  direction: "ltr" | "rtl";
  isDefault: boolean;
  isActive: boolean;
}

export interface PlatformRegionItem {
  id: string;
  name: string;
  type: string;
  parent: string | null;
  parentName: string | null;
  currencyId: string | null;
  currencyCode: string | null;
  currencySymbol: string | null;
  isFeatured: boolean;
  isActive: boolean;
}

const g = globalThis as typeof globalThis & {
  __platformMastersSeedPromise?: Promise<void> | null;
};

/**
 * Seeds PlatformTimezone, PlatformCurrency, and PlatformLanguage from starter defaults
 * whenever any of those collections is currently empty.
 */
export async function ensurePlatformMastersSeeded(): Promise<void> {
  if (g.__platformMastersSeedPromise) return g.__platformMastersSeedPromise;
  g.__platformMastersSeedPromise = (async () => {
    await connectDb();
    const [tzCount, curCount, langCount, regionCount] = await Promise.all([
      PlatformTimezone.countDocuments({}),
      PlatformCurrency.countDocuments({}),
      PlatformLanguage.countDocuments({}),
      PlatformRegion.countDocuments({}),
    ]);

    if (tzCount === 0) {
      await PlatformTimezone.insertMany(
        DEFAULT_TIMEZONES.map((tz) => ({
          name: tz.name,
          label: tz.label,
          is_default: Boolean(tz.isDefault),
          is_active: true,
        })),
        { ordered: false },
      ).catch(() => {});
    }

    if (curCount === 0) {
      await PlatformCurrency.insertMany(
        CURRENCIES.map((c, idx) => ({
          name: c.name,
          code: c.code,
          symbol: c.symbol,
          icon: "",
          is_default: c.code === "USD" || idx === 0,
          is_active: true,
        })),
        { ordered: false },
      ).catch(() => {});
    }

    if (langCount === 0) {
      await PlatformLanguage.insertMany(
        LANGUAGES.map((l, idx) => ({
          name: l.name,
          code: l.code,
          direction: l.direction,
          is_default: l.code === "en" || idx === 0,
          is_active: true,
        })),
        { ordered: false },
      ).catch(() => {});
    }

    if (regionCount === 0) {
      const currencyDocs = await PlatformCurrency.find({}).select("_id code").lean();
      const currencyByCode = new Map(currencyDocs.map((c) => [c.code.toUpperCase(), c._id]));

      const insertedCountries = await PlatformRegion.insertMany(
        WORLD_COUNTRIES.map((c) => ({
          name: c.name,
          type: "country",
          parent: null,
          currency: c.currencyCode ? (currencyByCode.get(c.currencyCode) ?? null) : null,
          is_featured: Boolean(c.featured),
          is_active: true,
        })),
        { ordered: false },
      ).catch(() => []);

      const indiaDoc =
        insertedCountries.find((d) => d.name === INDIA_COUNTRY_NAME) ??
        (await PlatformRegion.findOne({ name: INDIA_COUNTRY_NAME, type: "country" }).lean());

      if (indiaDoc) {
        const insertedStates = await PlatformRegion.insertMany(
          INDIA_STATES_CITIES.map((entry) => ({
            name: entry.state,
            type: "state",
            parent: indiaDoc._id,
            currency: null,
            is_featured: false,
            is_active: true,
          })),
          { ordered: false },
        ).catch(() => []);

        const stateIdByName = new Map(insertedStates.map((s) => [s.name, s._id]));
        const cityDocs: Array<{
          name: string;
          type: string;
          parent: unknown;
          currency: null;
          is_featured: boolean;
          is_active: boolean;
        }> = [];
        for (const entry of INDIA_STATES_CITIES) {
          const stateId = stateIdByName.get(entry.state);
          if (!stateId) continue;
          for (const cityName of entry.cities) {
            cityDocs.push({
              name: cityName,
              type: "city",
              parent: stateId,
              currency: null,
              is_featured: false,
              is_active: true,
            });
          }
        }
        if (cityDocs.length > 0) {
          await PlatformRegion.insertMany(cityDocs, { ordered: false }).catch(() => {});
        }
      }
    }
  })();

  try {
    await g.__platformMastersSeedPromise;
  } finally {
    g.__platformMastersSeedPromise = null;
  }
}

export async function listPlatformTimezones(opts?: { activeOnly?: boolean }): Promise<PlatformTimezoneItem[]> {
  await ensurePlatformMastersSeeded();
  const filter = opts?.activeOnly ? { is_active: true } : {};
  const docs = await PlatformTimezone.find(filter).sort({ is_default: -1, name: 1 }).lean();
  return docs.map((d) => ({
    id: String(d._id),
    name: d.name,
    label: d.label,
    isDefault: Boolean(d.is_default),
    isActive: d.is_active !== false,
  }));
}

export async function listPlatformCurrencies(opts?: { activeOnly?: boolean }): Promise<PlatformCurrencyItem[]> {
  await ensurePlatformMastersSeeded();
  const filter = opts?.activeOnly ? { is_active: true } : {};
  const docs = await PlatformCurrency.find(filter).sort({ is_default: -1, name: 1 }).lean();
  return docs.map((d) => ({
    id: String(d._id),
    name: d.name,
    code: d.code,
    symbol: d.symbol,
    icon: d.icon ?? "",
    isDefault: Boolean(d.is_default),
    isActive: d.is_active !== false,
  }));
}

export async function listPlatformLanguages(opts?: { activeOnly?: boolean }): Promise<PlatformLanguageItem[]> {
  await ensurePlatformMastersSeeded();
  const filter = opts?.activeOnly ? { is_active: true } : {};
  const docs = await PlatformLanguage.find(filter).sort({ is_default: -1, name: 1 }).lean();
  return docs.map((d) => ({
    id: String(d._id),
    name: d.name,
    code: d.code,
    direction: d.direction === "rtl" ? "rtl" : "ltr",
    isDefault: Boolean(d.is_default),
    isActive: d.is_active !== false,
  }));
}

export async function listPlatformRegions(opts?: { activeOnly?: boolean }): Promise<PlatformRegionItem[]> {
  await ensurePlatformMastersSeeded();
  const filter = opts?.activeOnly ? { is_active: true } : {};
  const docs = await PlatformRegion.find(filter)
    .populate("parent", "name")
    .populate("currency", "code symbol")
    .sort({ is_featured: -1, type: 1, name: 1 })
    .lean();
  return docs.map((d) => {
    const parentObj = d.parent as { _id?: unknown; name?: string } | null | undefined;
    const curObj = d.currency as { _id?: unknown; code?: string; symbol?: string } | null | undefined;
    return {
      id: String(d._id),
      name: d.name,
      type: d.type,
      parent: parentObj?._id ? String(parentObj._id) : null,
      parentName: parentObj?.name ?? null,
      currencyId: curObj?._id ? String(curObj._id) : null,
      currencyCode: curObj?.code ?? null,
      currencySymbol: curObj?.symbol ?? null,
      isFeatured: Boolean(d.is_featured),
      isActive: d.is_active !== false,
    };
  });
}

export async function distinctPlatformRegionTypes(): Promise<string[]> {
  await connectDb();
  return distinctValues(PlatformRegion, "type", [...DEFAULT_REGION_TYPES]);
}

/** Builds hierarchical option labels (Country -> ↳ State -> ↳ City) in O(N) time. */
export function buildRegionTreeOptions(
  regions: PlatformRegionItem[],
): Array<{ id: string; label: string; type: string; name: string }> {
  const ids = new Set(regions.map((r) => r.id));
  const byParent = new Map<string | null, PlatformRegionItem[]>();
  for (const item of regions) {
    const key = item.parent && ids.has(item.parent) ? item.parent : null;
    const list = byParent.get(key) ?? [];
    list.push(item);
    byParent.set(key, list);
  }
  for (const list of byParent.values()) {
    list.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.name.localeCompare(b.name));
  }

  const out: Array<{ id: string; label: string; type: string; name: string }> = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const item of byParent.get(parentId) ?? []) {
      const prefix = `${"\u00A0\u00A0\u00A0".repeat(depth)}${depth > 0 ? "↳ " : ""}`;
      const typeLabel = item.type ? `${item.type[0].toUpperCase()}${item.type.slice(1)}` : "";
      out.push({
        id: item.id,
        name: item.name,
        type: item.type,
        label: `${prefix}${item.name}${typeLabel ? ` (${typeLabel})` : ""}`,
      });
      if (depth < 8) walk(item.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}
