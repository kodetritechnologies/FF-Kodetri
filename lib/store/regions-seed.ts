import "server-only";
import { Types } from "mongoose";
import { connectDb } from "@/lib/db";
import { ensurePlatformMastersSeeded } from "@/lib/platform/masters";
import { clearWebsiteCache } from "@/lib/site/site-cache";
import { resolveWebsiteContext, runWithoutWebsiteScope } from "@/lib/tenant/context";
import { Currency } from "@/models/Currency";
import { PlatformRegion } from "@/models/PlatformRegion";
import { Region } from "@/models/Region";

const g = globalThis as typeof globalThis & {
  __websiteRegionSeedLocks?: Map<string, Promise<boolean>>;
};

/**
 * Populates a website's scoped Region tree (Countries -> States -> Cities) from
 * Super Admin's PlatformRegion master whenever the website currently has 0 regions.
 */
export async function ensureWebsiteRegions(): Promise<boolean> {
  const ctx = await resolveWebsiteContext();
  if (!ctx?.websiteId) return false;

  if (!g.__websiteRegionSeedLocks) {
    g.__websiteRegionSeedLocks = new Map();
  }
  const existingLock = g.__websiteRegionSeedLocks.get(ctx.websiteId);
  if (existingLock) return existingLock;

  const job = (async () => {
    await connectDb();
    if (await Region.exists({})) return false;

    await ensurePlatformMastersSeeded();
    const platformDocs = await runWithoutWebsiteScope(async () =>
      PlatformRegion.find({ is_active: true })
        .populate("currency", "code")
        .lean(),
    );
    if (!platformDocs.length) return false;

    const currencies = await Currency.find({}).select("_id code").lean();
    const currencyByCode = new Map(
      currencies.map((c) => [String(c.code ?? "").toUpperCase(), c._id]),
    );

    const idMap = new Map<string, Types.ObjectId>();
    for (const doc of platformDocs) {
      idMap.set(String(doc._id), new Types.ObjectId());
    }

    const websiteOid = new Types.ObjectId(ctx.websiteId);
    const docsToInsert = platformDocs.map((doc) => {
      const curObj = doc.currency as { code?: string } | null | undefined;
      const curCode = String(curObj?.code ?? "").toUpperCase();
      const mappedParent = doc.parent ? (idMap.get(String(doc.parent)) ?? null) : null;
      return {
        _id: idMap.get(String(doc._id))!,
        website_id: websiteOid,
        name: doc.name,
        code: "",
        type: doc.type,
        parent: mappedParent,
        is_active: true,
        currency: curCode ? (currencyByCode.get(curCode) ?? null) : null,
        is_featured: Boolean(doc.is_featured),
        featured_image: null,
      };
    });

    await Region.insertMany(docsToInsert, { ordered: false }).catch(() => {});
    await clearWebsiteCache(ctx.websiteId);
    return true;
  })();

  g.__websiteRegionSeedLocks.set(ctx.websiteId, job);
  try {
    return await job;
  } finally {
    g.__websiteRegionSeedLocks.delete(ctx.websiteId);
  }
}
