import "server-only";
import fs from "fs";
import { blockedIpFileFor, writeBlockedIpFile, type BlockedIp } from "@/lib/blocked-ips";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { requireWebsiteContext, resolveWebsitesAdminState, runWithWebsite, toWebsiteContext } from "@/lib/tenant/context";
import { Setting } from "@/models/Setting";
import { Website } from "@/models/Website";

const KEY = "blocked-ips";

/** The hand-made block list, expired entries left out. */
export async function getBlockedIps(): Promise<BlockedIp[]> {
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean();
  const now = Date.now();
  return (Array.isArray(doc?.value) ? (doc.value as BlockedIp[]) : []).filter((row) => row.until === null || row.until > now);
}

export async function saveBlockedIps(list: BlockedIp[]): Promise<void> {
  const ctx = await requireWebsiteContext();
  await saveSetting(KEY, list);
  writeBlockedIpFile(list, ctx.websiteId);
}

/** Recreates the proxy's per-website blocked IP files when missing. */
export async function ensureBlockedIpFile(): Promise<void> {
  await connectDb();
  const websites = await Website.find({}).lean();
  const adminStates = await resolveWebsitesAdminState(websites);
  for (const site of websites) {
    const file = blockedIpFileFor(String(site._id));
    if (fs.existsSync(file)) continue;
    const ctx = toWebsiteContext(site, adminStates.get(String(site._id))?.adminActive ?? false);
    const list = await runWithWebsite(ctx, () => getBlockedIps()).catch(() => []);
    writeBlockedIpFile(list, ctx.websiteId);
  }
}
