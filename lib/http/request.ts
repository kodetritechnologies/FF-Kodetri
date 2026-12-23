import { forbidden } from "@/lib/errors";
import { clientIpFrom } from "@/lib/http/client-ip";

type HeaderSource = { get(name: string): string | null };

/** The client IP, read through the trusted proxies only (see `clientIpFrom`). */
export function getClientIp(headers: HeaderSource): string {
  return clientIpFrom(headers);
}

/**
 * CSRF guard for cookie-authenticated route handlers that change data.
 * Server Actions already get this check from the framework.
 */
export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!origin || !host) throw forbidden("Request origin could not be verified");

  let originHost: string;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw forbidden("Request origin could not be verified");
  }
  if (originHost !== host) throw forbidden("Cross-site request blocked");
}
