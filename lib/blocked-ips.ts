import fs from "fs";
import path from "path";
import { dataDir, siteDataDir } from "@/lib/data-dir";

/**
 * IP addresses an admin blocked by hand (Admin → System → Blocked IPs), per website.
 * No server-only imports: the proxy loads this module.
 */
export interface BlockedIp {
  ip: string;
  reason: string;
  /** Milliseconds since 1970, or null for "until unblocked". */
  until: number | null;
  by: string;
  at: number;
}

export const BLOCKED_IP_FILE = dataDir("blocked-ips.json");

export function blockedIpFileFor(websiteId?: string | null): string {
  return websiteId ? siteDataDir(websiteId, "blocked-ips.json") : BLOCKED_IP_FILE;
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const IPV6 = /^[0-9a-f:]{2,39}$/i;

/** "  ::FFFF:1.2.3.4 " → "1.2.3.4"; null when it is not an IP address. */
export function normalIp(value: string): string | null {
  const ip = value.trim().toLowerCase().replace(/^::ffff:(?=\d+\.)/, "");
  if (IPV4.test(ip)) return ip;
  if (IPV6.test(ip) && ip.includes(":")) return ip;
  return null;
}

const FILE_CHECK_TTL_MS = 2_000;
const cachedByFile = new Map<string, { stamp: number; checkedAt: number; map: Map<string, BlockedIp> }>();

function blocked(file: string): Map<string, BlockedIp> {
  const now = Date.now();
  const hit = cachedByFile.get(file);
  if (hit && now - hit.checkedAt < FILE_CHECK_TTL_MS) return hit.map;
  let stamp = -1;
  try {
    stamp = fs.statSync(file).mtimeMs;
  } catch {
    cachedByFile.set(file, { stamp: -1, checkedAt: now, map: new Map() });
    return new Map();
  }
  if (hit && hit.stamp === stamp) {
    hit.checkedAt = now;
    return hit.map;
  }
  const map = new Map<string, BlockedIp>();
  try {
    const list = JSON.parse(fs.readFileSync(file, "utf8"));
    if (Array.isArray(list)) for (const row of list as BlockedIp[]) if (row && typeof row.ip === "string") map.set(row.ip, row);
  } catch {}
  cachedByFile.set(file, { stamp, checkedAt: now, map });
  return map;
}

/** Is this request's address blocked right now for this website? */
export function isIpBlocked(value: string | null | undefined, websiteId?: string | null): boolean {
  if (!value || !websiteId) return false;
  const map = blocked(blockedIpFileFor(websiteId));
  if (map.size === 0) return false;
  const ip = normalIp(value);
  const row = ip ? map.get(ip) : undefined;
  return !!row && (row.until === null || row.until > Date.now());
}

/** Writes the proxy's copy of the list. */
export function writeBlockedIpFile(list: BlockedIp[], websiteId?: string | null): void {
  const file = blockedIpFileFor(websiteId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(list));
  fs.renameSync(temp, file);
  cachedByFile.delete(file);
}
