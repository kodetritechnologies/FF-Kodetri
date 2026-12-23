import "server-only";
import { connectDb } from "@/lib/db";
import { clearWebsiteLookupCache, resolveWebsitesAdminState } from "@/lib/tenant/context";
import { Domain } from "@/models/Domain";
import { Website } from "@/models/Website";
import { writeHostMap, type HostMapData, type HostMapEntry } from "./host-map-file";

/** Rebuilds `.data/host-map.json` from MongoDB so proxy.ts can apply per-site redirects and IP blocks without querying DB. */
export async function syncHostMap(): Promise<HostMapData> {
  await connectDb();
  const [websites, domains] = await Promise.all([
    Website.find({}).select("_id admin_id slug primary_domain status is_default").sort({ created_at: 1 }).lean(),
    Domain.find({ verification_status: "verified" }).select("website_id domain").lean(),
  ]);

  const adminStates = await resolveWebsitesAdminState(websites);

  const slugs: Record<string, HostMapEntry> = {};
  const hosts: Record<string, HostMapEntry> = {};
  const bySite = new Map<string, HostMapEntry>();
  let defaultSite: HostMapEntry | null = null;

  for (const site of websites) {
    const state = adminStates.get(String(site._id));
    const entry: HostMapEntry = {
      websiteId: String(site._id),
      adminId: state?.adminId || (site.admin_id ? String(site.admin_id) : undefined),
      slug: site.slug,
      status: site.status,
      adminActive: state?.adminActive ?? false,
    };
    slugs[site.slug] = entry;
    if (site.primary_domain) hosts[site.primary_domain.toLowerCase()] = entry;
    bySite.set(entry.websiteId, entry);
    if (site.is_default || !defaultSite) defaultSite = entry;
  }

  for (const dom of domains) {
    const entry = bySite.get(String(dom.website_id));
    if (entry) hosts[dom.domain.toLowerCase()] = entry;
  }

  const data: HostMapData = { updatedAt: Date.now(), defaultSite, slugs, hosts };
  writeHostMap(data);
  clearWebsiteLookupCache();
  return data;
}
