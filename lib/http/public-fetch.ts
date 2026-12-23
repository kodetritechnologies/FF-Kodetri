import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

/** Address ranges that are not on the public internet (loopback, private, link-local, etc.). */
const PRIVATE = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["224.0.0.0", 3],
] as const)
  PRIVATE.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of [
  ["::", 128],
  ["::1", 128],
  ["fc00::", 7],
  ["fe80::", 10],
  ["ff00::", 8],
  ["64:ff9b::", 96],
] as const)
  PRIVATE.addSubnet(network, prefix, "ipv6");

/** An IPv4 address written as IPv6 ("::ffff:127.0.0.1" or "::ffff:7f00:1"), as plain IPv4. */
function unwrapMapped(address: string): string {
  const match = /^::ffff:(.+)$/i.exec(address);
  if (!match) return address;
  const rest = match[1];
  if (isIP(rest) === 4) return rest;
  const hex = /^([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i.exec(rest);
  if (!hex) return address;
  const high = parseInt(hex[1], 16);
  const low = parseInt(hex[2], 16);
  return [high >> 8, high & 255, low >> 8, low & 255].join(".");
}

/** True for an address on the public internet. */
export function isPublicAddress(raw: string): boolean {
  const address = unwrapMapped(raw.replace(/^\[|\]$/g, ""));
  const family = isIP(address);
  if (family === 4) return !PRIVATE.check(address, "ipv4");
  if (family === 6) return !PRIVATE.check(address, "ipv6");
  return false;
}

/**
 * DNS lookup that refuses private addresses. It runs when the connection is made, so the
 * address that is checked is the one connected to (no second lookup to trick).
 */
const publicLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    const list = addresses as unknown as LookupAddress[];
    const bad = list.find((entry) => !isPublicAddress(entry.address));
    if (bad || !list.length) return callback(new Error("addresses inside this network are not downloaded"), "", 0);
    if (options.all) return (callback as unknown as (err: null, all: LookupAddress[]) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

export interface PublicResponse {
  status: number;
  contentType: string;
  bytes: Uint8Array<ArrayBuffer>;
}

/**
 * Test setups only: "host:port" pairs that may be fetched although they are local
 * (PUBLIC_FETCH_TEST_HOSTS, comma separated). Never used in production.
 */
function testHost(target: URL): boolean {
  if (process.env.NODE_ENV === "production") return false;
  const list = (process.env.PUBLIC_FETCH_TEST_HOSTS ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  return list.includes(target.host);
}

/** GET a file from a public web address. No redirects, a time limit and a size limit. */
export function fetchPublic(url: string, maxBytes: number, timeoutMs = 20000): Promise<PublicResponse> {
  const target = new URL(url);
  if (!/^https?:$/.test(target.protocol)) return Promise.reject(new Error("not an http(s) address"));
  const host = target.hostname.replace(/^\[|\]$/g, "");
  const allowLocal = testHost(target);
  if (!allowLocal && (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")))
    return Promise.reject(new Error("local addresses are not downloaded"));
  if (!allowLocal && isIP(host) && !isPublicAddress(host)) return Promise.reject(new Error("addresses inside this network are not downloaded"));

  const client = target.protocol === "https:" ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.get(target, { ...(allowLocal ? {} : { lookup: publicLookup }), timeout: timeoutMs, headers: { "User-Agent": "Standalone importer" } }, (response) => {
      const status = response.statusCode ?? 0;
      if (status >= 300 && status < 400) {
        response.resume();
        return reject(new Error("the old site sent a redirect"));
      }
      const length = Number(response.headers["content-length"] ?? 0);
      if (length > maxBytes) {
        response.destroy();
        return reject(new Error("larger than the upload limit"));
      }
      const chunks: Buffer[] = [];
      let total = 0;
      response.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total > maxBytes) {
          response.destroy();
          reject(new Error("larger than the upload limit"));
        } else chunks.push(chunk);
      });
      response.on("end", () =>
        resolve({
          status,
          contentType: String(response.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase(),
          bytes: new Uint8Array(Buffer.concat(chunks)) as Uint8Array<ArrayBuffer>,
        }),
      );
      response.on("error", reject);
    });
    request.on("timeout", () => request.destroy(new Error("the old site did not answer in time")));
    request.on("error", reject);
  });
}
