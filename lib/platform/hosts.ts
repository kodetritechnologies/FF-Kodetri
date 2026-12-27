/**
 * Hostname helpers shared by proxy.ts and server code.
 * Must stay free of "server-only" and database imports so proxy.ts can use it safely.
 */

export function normalizeHost(header: string | null | undefined): string | null {
  const first = (header ?? "").split(",")[0]?.trim() ?? "";
  const host = first.toLowerCase().replace(/:\d{1,5}$/, "").replace(/\.$/, "");
  return host.length > 0 && host.length <= 253 && /^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(host) && !host.includes("..")
    ? host
    : null;
}

export function extractPort(header: string | null | undefined): string {
  const first = (header ?? "").split(",")[0]?.trim() ?? "";
  const match = /:(\d{1,5})$/.exec(first);
  return match ? `:${match[1]}` : "";
}

function appUrlParts(): { protocol: string; hostname: string; port: string; origin: string } {
  const raw = (process.env.APP_URL || "http://localhost:3000").replace(/\/+$/, "");
  try {
    const parsed = new URL(raw);
    return {
      protocol: parsed.protocol,
      hostname: parsed.hostname.toLowerCase(),
      port: parsed.port ? `:${parsed.port}` : "",
      origin: parsed.origin,
    };
  } catch {
    return { protocol: "http:", hostname: "localhost", port: ":3000", origin: "http://localhost:3000" };
  }
}

const MULTI_PART_TLDS = new Set([
  "co.uk",
  "org.uk",
  "me.uk",
  "ac.uk",
  "co.in",
  "net.in",
  "org.in",
  "ac.in",
  "gov.in",
  "com.au",
  "net.au",
  "org.au",
  "co.jp",
  "co.nz",
  "co.za",
  "com.br",
  "com.sg",
  "com.my",
  "com.pk",
  "com.bd",
]);

/**
 * Extracts the root/apex domain for tenant subdomains from a platform hostname
 * (e.g. "vyapaar.kodetri.com" -> "kodetri.com", "vyapaar.kodetri.co.in" -> "kodetri.co.in").
 */
export function deriveRootDomain(hostname: string): string {
  const clean = hostname.trim().toLowerCase().replace(/:\d{1,5}$/, "").replace(/\.$/, "");
  if (!clean || clean === "localhost" || clean.endsWith(".localhost") || /^\d+\.\d+\.\d+\.\d+$/.test(clean)) {
    return clean || "localhost";
  }
  const labels = clean.split(".").filter(Boolean);
  if (labels.length <= 2) return clean;
  const lastTwo = labels.slice(-2).join(".");
  if (MULTI_PART_TLDS.has(lastTwo)) {
    return labels.length >= 4 ? labels.slice(-3).join(".") : clean;
  }
  return lastTwo;
}

export function isLocalHost(host: string | null | undefined): boolean {
  const clean = (host ?? "").trim().toLowerCase().replace(/:\d{1,5}$/, "").replace(/\.$/, "");
  return clean === "localhost" || clean.endsWith(".localhost") || clean === "127.0.0.1";
}

export function platformRootDomain(requestHostHeader?: string | null): string {
  const reqHost = normalizeHost(requestHostHeader);
  if (reqHost) {
    if (isLocalHost(reqHost)) return "localhost";
    const explicit = (process.env.PLATFORM_ROOT_DOMAIN ?? "").trim().toLowerCase().replace(/:\d{1,5}$/, "");
    if (explicit && !isLocalHost(explicit) && (reqHost === explicit || reqHost.endsWith(`.${explicit}`))) {
      return explicit;
    }
    return deriveRootDomain(reqHost);
  }
  const explicit = (process.env.PLATFORM_ROOT_DOMAIN ?? "").trim().toLowerCase().replace(/:\d{1,5}$/, "");
  if (explicit) return explicit;
  return deriveRootDomain(appUrlParts().hostname);
}

export function platformHosts(): string[] {
  const configured = (process.env.PLATFORM_HOSTS ?? "")
    .split(",")
    .map((item) => item.trim().toLowerCase().replace(/:\d{1,5}$/, ""))
    .filter(Boolean);
  if (configured.length > 0) return configured;
  const host = appUrlParts().hostname;
  return host === "localhost" ? ["localhost", "127.0.0.1"] : [host];
}

export function isPlatformHost(host: string): boolean {
  return platformHosts().includes(host.toLowerCase());
}

export function platformDomainFor(slug: string, requestHostHeader?: string | null): string {
  return `${slug.toLowerCase()}.${platformRootDomain(requestHostHeader)}`;
}

export function effectivePrimaryDomain(
  slug: string,
  storedPrimary?: string | null,
  requestHostHeader?: string | null,
): string {
  const clean = (storedPrimary ?? "").trim().toLowerCase();
  const lowerSlug = slug.toLowerCase();
  const root = platformRootDomain(requestHostHeader);
  if (!clean) return `${lowerSlug}.${root}`;
  if (isLocalHost(root)) {
    const reqHost = normalizeHost(requestHostHeader);
    if (clean.startsWith(`${lowerSlug}.`)) return `${lowerSlug}.${root}`;
    if (reqHost && reqHost !== clean) return `${lowerSlug}.${root}`;
    return clean;
  }
  const appHost = appUrlParts().hostname;
  const reqHost = normalizeHost(requestHostHeader);
  if (
    isLocalHost(clean) ||
    clean === `${lowerSlug}.${appHost}` ||
    (reqHost && clean === `${lowerSlug}.${reqHost}`) ||
    platformHosts().some((ph) => clean === `${lowerSlug}.${ph}`)
  ) {
    return `${lowerSlug}.${root}`;
  }
  return clean;
}

export function slugFromHost(host: string): string | null {
  const lower = host.toLowerCase();
  if (lower.endsWith(".localhost")) {
    const slug = lower.slice(0, -".localhost".length);
    return slug && !slug.includes(".") && /^[a-z0-9-]+$/.test(slug) ? slug : null;
  }
  const root = platformRootDomain();
  const suffix = `.${root}`;
  if (!lower.endsWith(suffix)) return null;
  const slug = lower.slice(0, -suffix.length);
  return slug && !slug.includes(".") && /^[a-z0-9-]+$/.test(slug) ? slug : null;
}

export function platformOrigin(requestHostHeader?: string | null): string {
  const parts = appUrlParts();
  if (requestHostHeader) {
    const host = normalizeHost(requestHostHeader);
    const platformHost = host && isPlatformHost(host) ? host : parts.hostname;
    const localTarget = isLocalHost(platformHost) || Boolean(host && isLocalHost(host));
    const port = localTarget ? extractPort(requestHostHeader) || parts.port : extractPort(requestHostHeader);
    const proto = isLocalHost(platformHost)
      ? "http:"
      : parts.hostname === "localhost" || parts.hostname === "127.0.0.1"
        ? "https:"
        : parts.protocol;
    return `${proto}//${platformHost}${port}`;
  }
  return parts.origin;
}

export function websiteOrigin(domain: string, requestHostHeader?: string | null): string {
  const parts = appUrlParts();
  const root = platformRootDomain(requestHostHeader);
  const clean = domain.toLowerCase().replace(/:\d{1,5}$/, "");
  const reqHostClean = normalizeHost(requestHostHeader);
  const reqPort = requestHostHeader
    ? extractPort(requestHostHeader) || (reqHostClean && isLocalHost(reqHostClean) ? parts.port : "")
    : isLocalHost(parts.hostname)
      ? parts.port
      : "";
  const isLocal = isLocalHost(clean);
  const proto = isLocal
    ? "http:"
    : parts.hostname === "localhost" || parts.hostname === "127.0.0.1"
      ? "https:"
      : parts.protocol;
  const port =
    isLocal || clean === root || clean.endsWith(`.${root}`) || clean.endsWith(`.${parts.hostname}`)
      ? reqPort
      : "";
  return `${proto}//${clean}${port}`;
}
