/**
 * The visitor's IP address from the forwarded headers.
 *
 * `X-Forwarded-For` is a list that every proxy appends to, so only the entries added by
 * your own proxies can be trusted; anything to their left was sent by the client. With
 * `TRUSTED_PROXY_HOPS` proxies in front of the app (default 1, e.g. one nginx), the visitor
 * is the entry that many places from the right. Set it to 0 when the app faces the
 * internet directly: the forwarded headers are then ignored.
 */
export function clientIpFrom(headers: { get(name: string): string | null }): string {
  const raw = Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? "", 10);
  const hops = Number.isFinite(raw) && raw >= 0 ? raw : 1;
  if (hops === 0) return "unknown";

  const forwarded = headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (forwarded?.length) return forwarded[Math.max(0, forwarded.length - hops)];
  return headers.get("x-real-ip")?.trim() || "unknown";
}
