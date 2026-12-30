import fs from "fs";
import path from "path";
import { dataDir } from "@/lib/data-dir";
import { isPlatformHost, normalizeHost, slugFromHost } from "@/lib/platform/hosts";

export interface HostMapEntry {
  websiteId: string;
  adminId?: string;
  slug: string;
  status: string;
  adminActive: boolean;
}

export interface HostMapData {
  updatedAt: number;
  defaultSite: HostMapEntry | null;
  slugs: Record<string, HostMapEntry>;
  hosts: Record<string, HostMapEntry>;
}

export const HOST_MAP_FILE = dataDir("host-map.json");

const HOST_MAP_CHECK_TTL_MS = 2_000;
let cached: { stamp: number; checkedAt: number; data: HostMapData } | null = null;

export function readHostMap(): HostMapData {
  const now = Date.now();
  if (cached && now - cached.checkedAt < HOST_MAP_CHECK_TTL_MS) {
    return cached.data;
  }
  let stamp = -1;
  try {
    stamp = fs.statSync(HOST_MAP_FILE).mtimeMs;
  } catch {
    return { updatedAt: 0, defaultSite: null, slugs: {}, hosts: {} };
  }
  if (cached && cached.stamp === stamp) {
    cached.checkedAt = now;
    return cached.data;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(HOST_MAP_FILE, "utf8")) as Partial<HostMapData>;
    const data: HostMapData = {
      updatedAt: Number(parsed.updatedAt) || 0,
      defaultSite: parsed.defaultSite ?? null,
      slugs: parsed.slugs && typeof parsed.slugs === "object" ? parsed.slugs : {},
      hosts: parsed.hosts && typeof parsed.hosts === "object" ? parsed.hosts : {},
    };
    cached = { stamp, checkedAt: now, data };
    return data;
  } catch {
    return { updatedAt: 0, defaultSite: null, slugs: {}, hosts: {} };
  }
}

export function writeHostMap(data: HostMapData): void {
  fs.mkdirSync(path.dirname(HOST_MAP_FILE), { recursive: true });
  const temp = `${HOST_MAP_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(data));
  fs.renameSync(temp, HOST_MAP_FILE);
  cached = null;
}

export function lookupHostInMap(
  rawHost: string | null | undefined,
  options?: { allowDefault?: boolean },
): HostMapEntry | null {
  const host = normalizeHost(rawHost);
  if (!host) return null;
  const map = readHostMap();
  if (isPlatformHost(host)) {
    return options?.allowDefault ? map.defaultSite : null;
  }
  const slug = slugFromHost(host);
  if (slug && map.slugs[slug]) return map.slugs[slug];
  return map.hosts[host] ?? null;
}

export function adminIdForWebsiteInMap(websiteId: string | null | undefined): string | null {
  if (!websiteId) return null;
  const map = readHostMap();
  if (map.defaultSite?.websiteId === websiteId && map.defaultSite.adminId) {
    return map.defaultSite.adminId;
  }
  for (const entry of Object.values(map.slugs)) {
    if (entry.websiteId === websiteId && entry.adminId) return entry.adminId;
  }
  return null;
}
