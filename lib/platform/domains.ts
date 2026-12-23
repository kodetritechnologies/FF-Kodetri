import "server-only";
import crypto from "crypto";
import { resolve4, resolveCname, resolveTxt } from "node:dns/promises";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { isPlatformHost, normalizeHost, platformRootDomain } from "@/lib/platform/hosts";
import { syncHostMap } from "@/lib/platform/host-map";
import { Domain } from "@/models/Domain";
import { Website } from "@/models/Website";

const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function cleanCustomDomain(raw: string): string | null {
  const host = normalizeHost(raw);
  if (!host || !DOMAIN_RE.test(host)) return null;
  if (isPlatformHost(host)) return null;
  const root = platformRootDomain();
  if (host === root || host.endsWith(`.${root}`)) return null;
  return host;
}

export async function addCustomDomain(websiteId: string, rawDomain: string) {
  const domain = cleanCustomDomain(rawDomain);
  if (!domain) throw new Error("Enter a valid custom domain (not a platform subdomain).");
  await connectDb();
  if (await Domain.exists({ domain })) throw new Error(`Domain "${domain}" is already registered.`);
  const token = `kodetri-verify=${crypto.randomBytes(16).toString("hex")}`;
  const doc = await new Domain({
    website_id: websiteId,
    domain,
    verification_token: token,
    verification_status: "pending",
    ssl_status: "pending",
  }).save();
  return doc;
}

export async function verifyCustomDomain(domainId: string, forceApprove = false) {
  await connectDb();
  const doc = await Domain.findById(domainId);
  if (!doc) throw new Error("Domain not found.");

  if (forceApprove) {
    doc.verification_status = "verified";
    doc.verified_at = new Date();
    doc.ssl_status = "active";
    doc.last_checked_at = new Date();
    doc.last_error = "";
    await doc.save();
    await syncHostMap();
    return { ok: true, message: `Domain ${doc.domain} verified and activated.` };
  }

  let txtOk = false;
  let routeOk = false;
  let lastError = "";

  try {
    const records = await Promise.all([
      resolveTxt(`_kodetri-verify.${doc.domain}`).catch(() => [] as string[][]),
      resolveTxt(doc.domain).catch(() => [] as string[][]),
    ]);
    const flat = records.flat().map((parts) => parts.join(""));
    txtOk = flat.some((line) => line.includes(doc.verification_token));
  } catch {}

  const platformIps = (getEnv().PLATFORM_IPS ?? "")
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);
  const root = platformRootDomain();

  try {
    const [aRecords, cnames] = await Promise.all([
      resolve4(doc.domain).catch(() => [] as string[]),
      resolveCname(doc.domain).catch(() => [] as string[]),
    ]);
    const ipHit = platformIps.length > 0 && aRecords.some((ip) => platformIps.includes(ip));
    const cnameHit = cnames.some((c) => c.toLowerCase().endsWith(root));
    routeOk = ipHit || cnameHit || (platformIps.length === 0 && aRecords.length > 0);
  } catch {}

  if (!txtOk) {
    lastError = `TXT record "_kodetri-verify.${doc.domain}" with value "${doc.verification_token}" was not found.`;
  } else if (!routeOk) {
    lastError = `A/CNAME record for "${doc.domain}" does not point to this server yet.`;
  }

  doc.last_checked_at = new Date();
  if (txtOk && routeOk) {
    doc.verification_status = "verified";
    doc.verified_at = new Date();
    doc.ssl_status = "active";
    doc.last_error = "";
    await doc.save();
    await syncHostMap();
    return { ok: true, message: `Domain ${doc.domain} verified successfully.` };
  }

  doc.verification_status = "failed";
  doc.last_error = lastError;
  await doc.save();
  return { ok: false, message: lastError };
}

export async function setPrimaryDomainForWebsite(websiteId: string, domain: string) {
  await connectDb();
  const site = await Website.findById(websiteId);
  if (!site) throw new Error("Website not found.");
  const subdomain = `${site.slug}.${platformRootDomain()}`;
  if (domain !== subdomain) {
    const verified = await Domain.findOne({
      website_id: site._id,
      domain: domain.toLowerCase(),
      verification_status: "verified",
    }).lean();
    if (!verified) throw new Error("Verify this custom domain before setting it as primary.");
  }
  site.primary_domain = domain.toLowerCase();
  await site.save();
  await syncHostMap();
}

export async function removeCustomDomain(domainId: string) {
  await connectDb();
  const doc = await Domain.findById(domainId);
  if (!doc) return;
  const site = await Website.findById(doc.website_id);
  if (site && site.primary_domain === doc.domain) {
    site.primary_domain = `${site.slug}.${platformRootDomain()}`;
    await site.save();
  }
  await Domain.deleteOne({ _id: doc._id });
  await syncHostMap();
}
