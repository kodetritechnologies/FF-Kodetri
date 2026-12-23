import "server-only";
import fs from "fs";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { requireWebsiteContext, resolveWebsitesAdminState, runWithWebsite, toWebsiteContext } from "@/lib/tenant/context";
import { Setting } from "@/models/Setting";
import { Website } from "@/models/Website";
import { redirectFileFor, writeRedirectFile, type RedirectRule } from "./redirect-rules";

const KEY = "redirect-urls";

export async function getRedirectRules(): Promise<RedirectRule[]> {
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean();
  return Array.isArray(doc?.value) ? (doc.value as RedirectRule[]) : [];
}

export async function saveRedirectRules(rules: RedirectRule[]): Promise<void> {
  const ctx = await requireWebsiteContext();
  await saveSetting(KEY, rules);
  writeRedirectFile(rules, ctx.websiteId);
}

/** Recreates the proxy's per-website redirect files when missing. */
export async function ensureRedirectFile(): Promise<void> {
  await connectDb();
  const websites = await Website.find({}).lean();
  const adminStates = await resolveWebsitesAdminState(websites);
  for (const site of websites) {
    const file = redirectFileFor(String(site._id));
    if (fs.existsSync(file)) continue;
    const ctx = toWebsiteContext(site, adminStates.get(String(site._id))?.adminActive ?? false);
    const rules = await runWithWebsite(ctx, () => getRedirectRules()).catch(() => []);
    writeRedirectFile(rules, ctx.websiteId);
  }
}
