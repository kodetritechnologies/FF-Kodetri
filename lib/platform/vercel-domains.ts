import "server-only";
import { getEnv } from "@/lib/config/env";
import { createLogger } from "@/lib/logger";
import { platformRootDomain } from "@/lib/platform/hosts";
import { getPlatformSetting, savePlatformSetting } from "@/lib/platform/settings";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";

const logger = createLogger("vercel-domains");

export const PLATFORM_DOMAIN_PROVISIONING_KEY = "domain-provisioning";

export interface StoredDomainProvisioning {
  vercelEnabled: boolean;
  vercelTokenEncrypted: string;
  vercelProjectId: string;
  vercelTeamId: string;
  defaultIpv4: string;
  defaultCname: string;
}

export interface DomainProvisioningView {
  vercelEnabled: boolean;
  hasSavedToken: boolean;
  envConfigured: boolean;
  effectiveActive: boolean;
  source: "super_admin" | "env" | "none";
  vercelProjectId: string;
  vercelTeamId: string;
  defaultIpv4: string;
  defaultCname: string;
  effectiveIpv4: string;
  effectiveCname: string;
}

export interface ResolvedVercelConfig {
  active: boolean;
  source: "super_admin" | "env" | "none";
  token: string;
  projectId: string;
  teamId: string;
  defaultIpv4: string;
  defaultCname: string;
}

export interface VercelDomainChallenge {
  type: string;
  domain: string;
  value: string;
  reason?: string;
}

export interface VercelDomainSyncResult {
  ok: boolean;
  verified: boolean;
  misconfigured: boolean;
  recommendedIpv4: string;
  recommendedCname: string;
  challenge: VercelDomainChallenge | null;
  error?: string;
}

const IPV4_RE = /^(?:25[0-5]|2[0-4]\d|1?\d?\d)(?:\.(?:25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

function normalizeStored(raw: unknown): StoredDomainProvisioning {
  const obj = raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    vercelEnabled: obj.vercelEnabled === true,
    vercelTokenEncrypted: typeof obj.vercelTokenEncrypted === "string" ? obj.vercelTokenEncrypted : "",
    vercelProjectId: typeof obj.vercelProjectId === "string" ? obj.vercelProjectId.trim() : "",
    vercelTeamId: typeof obj.vercelTeamId === "string" ? obj.vercelTeamId.trim() : "",
    defaultIpv4: typeof obj.defaultIpv4 === "string" ? obj.defaultIpv4.trim() : "",
    defaultCname: typeof obj.defaultCname === "string" ? obj.defaultCname.trim().toLowerCase() : "",
  };
}

export async function getStoredDomainProvisioning(): Promise<StoredDomainProvisioning> {
  const raw = await getPlatformSetting(PLATFORM_DOMAIN_PROVISIONING_KEY);
  return normalizeStored(raw);
}

export async function resolveVercelDomainConfig(): Promise<ResolvedVercelConfig> {
  const stored = await getStoredDomainProvisioning().catch(() => normalizeStored(null));
  const env = getEnv();
  const envToken = env.VERCEL_TOKEN.trim();
  const envProject = env.VERCEL_PROJECT_ID.trim();
  const envTeam = env.VERCEL_TEAM_ID.trim();
  const envPlatformIp =
    (env.PLATFORM_IPS ?? "")
      .split(",")
      .map((ip) => ip.trim())
      .find((ip) => IPV4_RE.test(ip)) ?? "";

  let decryptedStoredToken = "";
  if (stored.vercelEnabled && stored.vercelTokenEncrypted) {
    try {
      decryptedStoredToken = decryptSecret(stored.vercelTokenEncrypted).trim();
    } catch (error) {
      logger.error("Could not decrypt saved Vercel API token", error);
    }
  }

  const root = platformRootDomain();
  const defaultCnameFallback =
    stored.defaultCname ||
    (process.env.VERCEL || (stored.vercelEnabled && Boolean(stored.vercelProjectId)) || (envToken && envProject)
      ? "cname.vercel-dns.com"
      : root && root !== "localhost"
        ? root
        : "");
  const defaultIpv4Fallback =
    stored.defaultIpv4 ||
    envPlatformIp ||
    (process.env.VERCEL || (stored.vercelEnabled && Boolean(stored.vercelProjectId)) || (envToken && envProject)
      ? "76.76.21.21"
      : "");

  if (stored.vercelEnabled && decryptedStoredToken && stored.vercelProjectId) {
    return {
      active: true,
      source: "super_admin",
      token: decryptedStoredToken,
      projectId: stored.vercelProjectId,
      teamId: stored.vercelTeamId,
      defaultIpv4: defaultIpv4Fallback,
      defaultCname: defaultCnameFallback,
    };
  }

  if (envToken && envProject) {
    return {
      active: true,
      source: "env",
      token: envToken,
      projectId: envProject,
      teamId: envTeam,
      defaultIpv4: defaultIpv4Fallback,
      defaultCname: defaultCnameFallback,
    };
  }

  return {
    active: false,
    source: "none",
    token: "",
    projectId: stored.vercelProjectId || envProject,
    teamId: stored.vercelTeamId || envTeam,
    defaultIpv4: defaultIpv4Fallback,
    defaultCname: defaultCnameFallback,
  };
}

export async function getDomainProvisioningView(): Promise<DomainProvisioningView> {
  const [stored, resolved] = await Promise.all([
    getStoredDomainProvisioning().catch(() => normalizeStored(null)),
    resolveVercelDomainConfig(),
  ]);
  const env = getEnv();
  const envConfigured = Boolean(env.VERCEL_TOKEN.trim() && env.VERCEL_PROJECT_ID.trim());
  return {
    vercelEnabled: stored.vercelEnabled,
    hasSavedToken: Boolean(stored.vercelTokenEncrypted),
    envConfigured,
    effectiveActive: resolved.active,
    source: resolved.source,
    vercelProjectId: stored.vercelProjectId,
    vercelTeamId: stored.vercelTeamId,
    defaultIpv4: stored.defaultIpv4,
    defaultCname: stored.defaultCname,
    effectiveIpv4: resolved.defaultIpv4,
    effectiveCname: resolved.defaultCname,
  };
}

export async function saveDomainProvisioningConfig(input: {
  vercelEnabled: boolean;
  vercelToken?: string;
  vercelProjectId: string;
  vercelTeamId?: string;
  defaultIpv4?: string;
  defaultCname?: string;
}): Promise<{ ok: true } | { ok: false; message: string; errors?: Record<string, string> }> {
  const current = await getStoredDomainProvisioning();
  const errors: Record<string, string> = {};

  const projectId = input.vercelProjectId.trim().slice(0, 120);
  const teamId = (input.vercelTeamId ?? "").trim().slice(0, 120);
  const defaultIpv4 = (input.defaultIpv4 ?? "").trim();
  const defaultCname = (input.defaultCname ?? "").trim().toLowerCase().replace(/\.$/, "");
  const typedToken = (input.vercelToken ?? "").trim();

  if (defaultIpv4 && !IPV4_RE.test(defaultIpv4)) {
    errors.defaultIpv4 = "Enter a valid IPv4 address (e.g., 76.76.21.21).";
  }
  if (defaultCname && !HOST_RE.test(defaultCname)) {
    errors.defaultCname = "Enter a valid CNAME hostname (e.g., cname.vercel-dns.com).";
  }
  if (input.vercelEnabled) {
    if (!projectId) errors.vercelProjectId = "Vercel Project ID or name is required.";
    if (!typedToken && !current.vercelTokenEncrypted) {
      errors.vercelToken = "Vercel API Token is required when auto-provisioning is enabled.";
    }
  }
  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please fix the highlighted fields.", errors };
  }

  let encryptedToken = current.vercelTokenEncrypted;
  if (typedToken) {
    encryptedToken = encryptSecret(typedToken);
  }

  await savePlatformSetting(PLATFORM_DOMAIN_PROVISIONING_KEY, {
    vercelEnabled: input.vercelEnabled,
    vercelTokenEncrypted: encryptedToken,
    vercelProjectId: projectId,
    vercelTeamId: teamId,
    defaultIpv4,
    defaultCname,
  } satisfies StoredDomainProvisioning);

  return { ok: true };
}

function teamQuery(teamId: string): string {
  if (!teamId) return "";
  return teamId.startsWith("team_")
    ? `?teamId=${encodeURIComponent(teamId)}`
    : `?slug=${encodeURIComponent(teamId)}`;
}

async function vercelJson<T = Record<string, unknown>>(
  apiPath: string,
  creds: ResolvedVercelConfig,
  init: RequestInit = {},
): Promise<{ status: number; data: T | null }> {
  const sep = apiPath.includes("?") ? "&" : "";
  const tq = teamQuery(creds.teamId);
  const query = tq ? (sep ? `${sep}${tq.slice(1)}` : tq) : "";
  const url = `https://api.vercel.com${apiPath}${query}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${creds.token}`,
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });
    const text = await res.text();
    let parsed: T | null = null;
    try {
      parsed = text ? (JSON.parse(text) as T) : null;
    } catch {
      parsed = null;
    }
    return { status: res.status, data: parsed };
  } finally {
    clearTimeout(timer);
  }
}

interface VercelConfigResponse {
  configuredBy?: string | null;
  misconfigured?: boolean;
  recommendedIPv4?: Array<{ rank?: number; value?: string[] }>;
  recommendedCNAME?: Array<{ rank?: number; value?: string }>;
  error?: { code?: string; message?: string };
}

interface VercelDomainResponse {
  name?: string;
  verified?: boolean;
  verification?: Array<{ type?: string; domain?: string; value?: string; reason?: string }>;
  error?: { code?: string; message?: string };
}

function pickRecommendedDns(cfg: VercelConfigResponse | null, fallbackIp: string, fallbackCname: string) {
  let recommendedIpv4 = "";
  if (Array.isArray(cfg?.recommendedIPv4)) {
    const sorted = [...cfg.recommendedIPv4].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
    for (const item of sorted) {
      const hit = item.value?.find((v) => IPV4_RE.test(v));
      if (hit) {
        recommendedIpv4 = hit;
        break;
      }
    }
  }
  let recommendedCname = "";
  if (Array.isArray(cfg?.recommendedCNAME)) {
    const sorted = [...cfg.recommendedCNAME].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99));
    for (const item of sorted) {
      if (typeof item.value === "string" && item.value.trim()) {
        recommendedCname = item.value.trim().replace(/\.$/, "");
        break;
      }
    }
  }
  return {
    recommendedIpv4: recommendedIpv4 || fallbackIp,
    recommendedCname: recommendedCname || fallbackCname,
  };
}

function firstChallenge(dom: VercelDomainResponse | null): VercelDomainChallenge | null {
  const row = Array.isArray(dom?.verification) ? dom.verification[0] : null;
  if (!row || !row.type || !row.domain || !row.value) return null;
  return {
    type: String(row.type),
    domain: String(row.domain),
    value: String(row.value),
    ...(row.reason ? { reason: String(row.reason) } : {}),
  };
}

/** Adds a custom domain to the configured Vercel project and fetches recommended DNS targets. */
export async function addVercelProjectDomain(domain: string): Promise<VercelDomainSyncResult> {
  const creds = await resolveVercelDomainConfig();
  if (!creds.active) {
    return {
      ok: false,
      verified: false,
      misconfigured: true,
      recommendedIpv4: creds.defaultIpv4,
      recommendedCname: creds.defaultCname,
      challenge: null,
    };
  }

  try {
    const projectRef = encodeURIComponent(creds.projectId);
    let addRes = await vercelJson<VercelDomainResponse>(
      `/v10/projects/${projectRef}/domains`,
      creds,
      { method: "POST", body: JSON.stringify({ name: domain }) },
    );

    // If it already exists on this project, inspect its current verification details
    if (addRes.status === 409) {
      const inspectRes = await vercelJson<VercelDomainResponse>(
        `/v9/projects/${projectRef}/domains/${encodeURIComponent(domain)}`,
        creds,
      );
      if (inspectRes.status >= 200 && inspectRes.status < 300) {
        addRes = inspectRes;
      } else {
        const msg =
          addRes.data?.error?.message ||
          "This domain is currently attached to another Vercel project or team.";
        return {
          ok: false,
          verified: false,
          misconfigured: true,
          recommendedIpv4: creds.defaultIpv4,
          recommendedCname: creds.defaultCname,
          challenge: null,
          error: msg,
        };
      }
    } else if (addRes.status < 200 || addRes.status >= 300) {
      const msg = addRes.data?.error?.message || `Vercel API error (${addRes.status}).`;
      return {
        ok: false,
        verified: false,
        misconfigured: true,
        recommendedIpv4: creds.defaultIpv4,
        recommendedCname: creds.defaultCname,
        challenge: null,
        error: msg,
      };
    }

    const cfgRes = await vercelJson<VercelConfigResponse>(
      `/v6/domains/${encodeURIComponent(domain)}/config`,
      creds,
    );
    const { recommendedIpv4, recommendedCname } = pickRecommendedDns(
      cfgRes.data,
      creds.defaultIpv4,
      creds.defaultCname,
    );
    const misconfigured = cfgRes.data?.misconfigured !== false;
    const verified = Boolean(addRes.data?.verified) && !misconfigured;

    return {
      ok: true,
      verified,
      misconfigured,
      recommendedIpv4,
      recommendedCname,
      challenge: firstChallenge(addRes.data),
    };
  } catch (error) {
    logger.warn(`Vercel domain add failed for ${domain}`, {
      error: (error as Error).message?.slice(0, 200),
    });
    return {
      ok: false,
      verified: false,
      misconfigured: true,
      recommendedIpv4: creds.defaultIpv4,
      recommendedCname: creds.defaultCname,
      challenge: null,
      error: "Could not reach Vercel Domains API.",
    };
  }
}

/** Triggers Vercel domain verification + DNS configuration check. */
export async function verifyVercelProjectDomain(domain: string): Promise<VercelDomainSyncResult> {
  const creds = await resolveVercelDomainConfig();
  if (!creds.active) {
    return {
      ok: false,
      verified: false,
      misconfigured: true,
      recommendedIpv4: creds.defaultIpv4,
      recommendedCname: creds.defaultCname,
      challenge: null,
    };
  }

  try {
    const projectRef = encodeURIComponent(creds.projectId);
    const encodedDomain = encodeURIComponent(domain);

    let [verifyRes, cfgRes] = await Promise.all([
      vercelJson<VercelDomainResponse>(`/v9/projects/${projectRef}/domains/${encodedDomain}/verify`, creds, {
        method: "POST",
      }),
      vercelJson<VercelConfigResponse>(`/v6/domains/${encodedDomain}/config`, creds),
    ]);

    // If not yet added to the Vercel project (e.g., added before Vercel API was enabled), attach it now.
    if (verifyRes.status === 404) {
      await addVercelProjectDomain(domain);
      [verifyRes, cfgRes] = await Promise.all([
        vercelJson<VercelDomainResponse>(`/v9/projects/${projectRef}/domains/${encodedDomain}/verify`, creds, {
          method: "POST",
        }),
        vercelJson<VercelConfigResponse>(`/v6/domains/${encodedDomain}/config`, creds),
      ]);
    }

    if (verifyRes.status < 200 || verifyRes.status >= 300) {
      const msg = verifyRes.data?.error?.message || `Vercel verification error (${verifyRes.status}).`;
      const { recommendedIpv4, recommendedCname } = pickRecommendedDns(
        cfgRes.data,
        creds.defaultIpv4,
        creds.defaultCname,
      );
      return {
        ok: false,
        verified: false,
        misconfigured: cfgRes.data?.misconfigured !== false,
        recommendedIpv4,
        recommendedCname,
        challenge: firstChallenge(verifyRes.data),
        error: msg,
      };
    }

    const { recommendedIpv4, recommendedCname } = pickRecommendedDns(
      cfgRes.data,
      creds.defaultIpv4,
      creds.defaultCname,
    );
    const misconfigured = cfgRes.data?.misconfigured !== false;
    const domainVerified = verifyRes.data?.verified === true;
    return {
      ok: true,
      verified: domainVerified && !misconfigured,
      misconfigured,
      recommendedIpv4,
      recommendedCname,
      challenge: firstChallenge(verifyRes.data),
    };
  } catch (error) {
    logger.warn(`Vercel domain verify failed for ${domain}`, {
      error: (error as Error).message?.slice(0, 200),
    });
    return {
      ok: false,
      verified: false,
      misconfigured: true,
      recommendedIpv4: creds.defaultIpv4,
      recommendedCname: creds.defaultCname,
      challenge: null,
      error: "Could not reach Vercel Domains API.",
    };
  }
}

/** Removes a custom domain from the Vercel project (best-effort). */
export async function removeVercelProjectDomain(domain: string): Promise<void> {
  const creds = await resolveVercelDomainConfig();
  if (!creds.active) return;
  try {
    const projectRef = encodeURIComponent(creds.projectId);
    await vercelJson(`/v9/projects/${projectRef}/domains/${encodeURIComponent(domain)}`, creds, {
      method: "DELETE",
    });
  } catch (error) {
    logger.warn(`Vercel domain delete failed for ${domain}`, {
      error: (error as Error).message?.slice(0, 200),
    });
  }
}
