import type { Schema } from "mongoose";
import { cacheInvalidateTag, cacheRemember } from "@/lib/cache";
import { resolveWebsiteContext } from "@/lib/tenant/context";

/** Public website data is kept this long; any content change clears it at once. */
const SITE_TTL_SECONDS = 300;
export const SITE_CACHE_TAG = "site";

/** A website read (page, menu, settings…) served from the cache when it is fresh. */
export function siteCached<T>(key: string, compute: () => Promise<T>): Promise<T> {
  return cacheRemember(`site:${key}`, SITE_TTL_SECONDS, compute, [SITE_CACHE_TAG]);
}

/** Drops every cached website read for the active (or specified) website. */
export async function clearWebsiteCache(websiteId?: string | null): Promise<void> {
  const id = websiteId || (await resolveWebsiteContext())?.websiteId || null;
  if (!id) return;
  await cacheInvalidateTag(SITE_CACHE_TAG, { websiteId: id });
}

const WRITES = [
  "save",
  "insertMany",
  "updateOne",
  "updateMany",
  "replaceOne",
  "deleteOne",
  "deleteMany",
  "findOneAndUpdate",
  "findOneAndDelete",
  "findOneAndReplace",
] as const;

/**
 * Marks a collection as website content: every write to it clears that website's cache,
 * so an edit shows on the site on the next visit, whichever screen or API made it.
 */
export function watchSiteContent(schema: Schema): void {
  for (const hook of WRITES) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- one handler for document and query hooks
    schema.post(hook as any, function (this: any, doc: any) {
      const fromDoc = doc?.website_id ? String(doc.website_id) : null;
      const fromArray = Array.isArray(doc) && doc[0]?.website_id ? String(doc[0].website_id) : null;
      const fromFilter = this?.getFilter?.()?.website_id ? String(this.getFilter().website_id) : null;
      void clearWebsiteCache(fromDoc || fromArray || fromFilter);
    });
  }
}
