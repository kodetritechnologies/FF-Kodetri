import "server-only";
import crypto from "crypto";
import { resolve4, resolveCname, resolveTxt } from "node:dns/promises";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { isPlatformHost, normalizeHost, platformRootDomain } from "@/lib/platform/hosts";
import { syncHostMap } from "@/lib/platform/host-map";
import {
  addVercelProjectDomain,
  removeVercelProjectDomain,
  resolveVercelDomainConfig,
  verifyVercelProjectDomain,
  type VercelDomainSyncResult,
} from "@/lib/platform/vercel-domains";
import { Domain } from "@/models/Domain";
import { Website } from "@/models/Website";

const DOMAIN_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;

export function cleanCustomDomain(raw: string): string | null {
  let candidate = String(raw ?? "").trim();
  candidate = candidate.replace(/^https?:\/\//i, "").split("/")[0]?.split("?")[0]?.split("#")[0] ?? "";
  const host = normalizeHost(candidate);
  if (!host || !DOMAIN_RE.test(host)) return null;
  if (isPlatformHost(host)) return null;
  const root = platformRootDomain();
  if (host === root || host.endsWith(`.${root}`)) return null;
  return host;
}

export async function getDnsSetupGuideInfo() {
  const cfg = await resolveVercelDomainConfig();
  const root = platformRootDomain();
  return {
    vercelEnabled: cfg.active,
    source: cfg.source,
    ipv4: cfg.defaultIpv4,
    cname: cfg.defaultCname,
    platformRoot: root,
  };
}

export async function addCustomDomain(websiteId: string, rawDomain: string) {
  const domain = cleanCustomDomain(rawDomain);
  if (!domain) throw new Error("Enter a valid custom domain (not a platform subdomain).");
  await connectDb();
  if (await Domain.exists({ domain })) throw new Error(`Domain "${domain}" is already registered.`);
  const token = `kodetri-verify=${crypto.randomBytes(16).toString("hex")}`;

  const cfg = await resolveVercelDomainConfig();
  let sync: VercelDomainSyncResult | null = null;
  if (cfg.active) {
    sync = await addVercelProjectDomain(domain);
  }

  const autoVerified = Boolean(sync?.ok && sync.verified && !sync.misconfigured);
  const doc = await new Domain({
    website_id: websiteId,
    domain,
    verification_token: token,
    verification_status: autoVerified ? "verified" : "pending",
    verified_at: autoVerified ? new Date() : null,
    ssl_status: autoVerified ? "active" : "pending",
    last_checked_at: sync ? new Date() : null,
    last_error: sync?.ok === false && sync.error ? sync.error : "",
    vercel_verified: Boolean(sync?.verified),
    vercel_misconfigured: Boolean(sync?.misconfigured ?? false),
    recommended_ipv4: sync?.recommendedIpv4 || cfg.defaultIpv4 || "",
    recommended_cname: sync?.recommendedCname || cfg.defaultCname || "",
    vercel_challenge: sync?.challenge ?? null,
  }).save();

  if (autoVerified) {
    await syncHostMap();
  }
  return doc;
}

export async function addCustomDomainsWithCompanion(
  websiteId: string,
  rawDomain: string,
  includeWww: boolean,
): Promise<{ added: string[]; warnings: string[] }> {
  const domain = cleanCustomDomain(rawDomain);
  if (!domain) throw new Error("Enter a valid custom domain (e.g., mybrand.com).");

  const doc = await addCustomDomain(websiteId, domain);
  const added = [doc.domain];
  const warnings: string[] = [];

  if (includeWww && !domain.startsWith("www.") && domain.split(".").length === 2) {
    const wwwDomain = `www.${domain}`;
    try {
      const wwwDoc = await addCustomDomain(websiteId, wwwDomain);
      added.push(wwwDoc.domain);
    } catch (err) {
      warnings.push((err as Error).message);
    }
  }

  return { added, warnings };
}

function isVercelDnsHostname(host: string): boolean {
  const clean = host.trim().toLowerCase().replace(/\.$/, "");
  return clean === "cname.vercel-dns.com" || /\.vercel-dns(?:-\d+)?\.com$/.test(clean);
}

export async function verifyCustomDomain(
  domainId: string,
  forceApprove = false,
  expectedWebsiteId?: string,
) {
  await connectDb();
  const doc = await Domain.findById(domainId);
  if (!doc || (expectedWebsiteId && String(doc.website_id) !== expectedWebsiteId)) {
    throw new Error("Domain not found.");
  }

  const cfg = await resolveVercelDomainConfig();

  if (forceApprove) {
    if (cfg.active) {
      await addVercelProjectDomain(doc.domain).catch(() => {});
    }
    doc.verification_status = "verified";
    doc.verified_at = new Date();
    doc.ssl_status = "active";
    doc.last_checked_at = new Date();
    doc.last_error = "";
    await doc.save();
    await syncHostMap();
    return { ok: true, message: `Domain ${doc.domain} verified and activated.` };
  }

  let vercelSync: VercelDomainSyncResult | null = null;
  if (cfg.active) {
    vercelSync = await verifyVercelProjectDomain(doc.domain);
    doc.vercel_verified = vercelSync.verified;
    doc.vercel_misconfigured = vercelSync.misconfigured;
    if (vercelSync.recommendedIpv4) doc.recommended_ipv4 = vercelSync.recommendedIpv4;
    if (vercelSync.recommendedCname) doc.recommended_cname = vercelSync.recommendedCname;
    doc.vercel_challenge = vercelSync.challenge ?? null;
  }

  const challenge = doc.vercel_challenge as { domain?: string; value?: string } | null;
  const txtTargets = [`_kodetri-verify.${doc.domain}`, doc.domain];
  if (challenge?.domain) txtTargets.push(challenge.domain.replace(/\.$/, ""));

  const [txtResults, aRecords, cnames] = await Promise.all([
    Promise.all(txtTargets.map((host) => resolveTxt(host).catch(() => [] as string[][]))),
    resolve4(doc.domain).catch(() => [] as string[]),
    resolveCname(doc.domain).catch(() => [] as string[]),
  ]);

  const flatTxt = txtResults.flat().map((parts) => parts.join(""));
  const txtOk =
    flatTxt.some((line) => line.includes(doc.verification_token)) ||
    Boolean(challenge?.value && flatTxt.some((line) => line.includes(challenge.value!)));

  const platformIps = (getEnv().PLATFORM_IPS ?? "")
    .split(",")
    .map((ip) => ip.trim())
    .filter(Boolean);
  const root = platformRootDomain();

  const knownTargetIps = new Set(
    [
      ...platformIps,
      cfg.defaultIpv4,
      doc.recommended_ipv4,
      vercelSync?.recommendedIpv4 ?? "",
      ...(cfg.active || process.env.VERCEL ? ["76.76.21.21"] : []),
    ]
      .map((ip) => ip.trim())
      .filter(Boolean),
  );

  const knownCnameTargets = new Set(
    [cfg.defaultCname, doc.recommended_cname, vercelSync?.recommendedCname ?? ""]
      .map((c) => c.trim().toLowerCase().replace(/\.$/, ""))
      .filter(Boolean),
  );

  const aHit = aRecords.some((ip) => knownTargetIps.has(ip));
  const cnameHit = cnames.some((raw) => {
    const c = raw.trim().toLowerCase().replace(/\.$/, "");
    if (!c) return false;
    if (root && root !== "localhost" && (c === root || c.endsWith(`.${root}`))) return true;
    if ((cfg.active || process.env.VERCEL || knownCnameTargets.has("cname.vercel-dns.com")) && isVercelDnsHostname(c)) {
      return true;
    }
    return knownCnameTargets.has(c);
  });

  const routeOk = aHit || cnameHit;
  const vercelPassed = Boolean(vercelSync?.ok && vercelSync.verified && !vercelSync.misconfigured);
  // Pointing an A record specifically to our configured server IP or a CNAME specifically to our
  // platform/Vercel target proves domain control cleanly without extra TXT friction on GoDaddy/Hostinger.
  const directDnsVerified =
    (!cfg.active && routeOk) ||
    (!cfg.active && txtOk && (aRecords.length > 0 || cnameHit));
  const isVerified = vercelPassed || (directDnsVerified && !challenge?.value);

  doc.last_checked_at = new Date();
  if (isVerified) {
    doc.verification_status = "verified";
    doc.verified_at = new Date();
    doc.ssl_status = "active";
    doc.last_error = "";
    await doc.save();
    await syncHostMap();
    return {
      ok: true,
      message: vercelPassed
        ? `Domain ${doc.domain} verified & SSL activated via Vercel.`
        : `Domain ${doc.domain} verified and activated.`,
    };
  }

  let lastError = "";
  const targetIpv4 = vercelSync?.recommendedIpv4 || doc.recommended_ipv4 || cfg.defaultIpv4;
  const targetCname = vercelSync?.recommendedCname || doc.recommended_cname || cfg.defaultCname;
  const seenDns = [
    aRecords.length ? `A: ${aRecords.join(", ")}` : "",
    cnames.length ? `CNAME: ${cnames.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join(" | ");

  if (challenge?.domain && challenge?.value) {
    lastError = `Vercel requires TXT verification record "${challenge.domain}" = "${challenge.value}"${seenDns ? ` (current DNS: ${seenDns})` : ""}.`;
  } else if (cfg.active && vercelSync?.error) {
    lastError = `${vercelSync.error}${seenDns ? ` (current DNS: ${seenDns})` : ""}`;
  } else if (!routeOk) {
    const expectedParts = [
      targetIpv4 ? `A record (@) -> ${targetIpv4}` : "",
      targetCname ? `CNAME (www) -> ${targetCname}` : "",
    ].filter(Boolean);
    lastError = expectedParts.length
      ? `DNS is not pointing to this platform yet. Set ${expectedParts.join(" or ")}.${seenDns ? ` Currently detected: ${seenDns}.` : " No A/CNAME records detected yet."}`
      : `A/CNAME record for "${doc.domain}" does not point to this server yet.`;
  } else if (!txtOk) {
    lastError = `TXT record "_kodetri-verify.${doc.domain}" with value "${doc.verification_token}" was not found.`;
  } else {
    lastError = "DNS is still propagating on Vercel edge. Please retry in 1–2 minutes.";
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
  const cleanTarget = domain.trim().toLowerCase();
  if (cleanTarget !== subdomain) {
    const verified = await Domain.findOne({
      website_id: site._id,
      domain: cleanTarget,
      verification_status: "verified",
    }).lean();
    if (!verified) throw new Error("Verify this custom domain before setting it as primary.");
  }
  site.primary_domain = cleanTarget;
  await site.save();
  await syncHostMap();
}

export async function removeCustomDomain(domainId: string, expectedWebsiteId?: string) {
  await connectDb();
  const doc = await Domain.findById(domainId);
  if (!doc || (expectedWebsiteId && String(doc.website_id) !== expectedWebsiteId)) return;

  await removeVercelProjectDomain(doc.domain).catch(() => {});

  const site = await Website.findById(doc.website_id);
  if (site && site.primary_domain === doc.domain) {
    site.primary_domain = `${site.slug}.${platformRootDomain()}`;
    await site.save();
  }
  await Domain.deleteOne({ _id: doc._id });
  await syncHostMap();
}
