import "server-only";
import { getEnv } from "@/lib/config/env";
import { getClientIp } from "@/lib/http/request";
import { handleApiError, ok } from "@/lib/http/response";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getWebsiteContext } from "@/lib/tenant/context";
import { verifyApiKey } from "./keys";

/** Apps and other websites call the API from anywhere, so any origin may read it. */
const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "x-api-key, access_key, authorization, content-type, accept, x-cart-key",
  "Access-Control-Expose-Headers": "x-auth-token, x-cart-key",
  "Access-Control-Max-Age": "86400",
};

function withCors(response: Response): Response {
  for (const [name, value] of Object.entries(CORS)) response.headers.set(name, value);
  return response;
}

/** Answers the browser's preflight request. */
export const preflight = () => withCors(new Response(null, { status: 204 }));

/**
 * Wraps a /api/v1 handler: limits requests, checks the API key (unless `open`),
 * adds CORS headers and turns errors into the standard JSON answer.
 */
export function v1<Ctx>(
  handler: (request: Request, context: Ctx, key: { id: string; name: string } | null) => Promise<Response>,
  options: { open?: boolean; perMinute?: number } = {},
) {
  return async (request: Request, context: Ctx): Promise<Response> => {
    try {
      const ip = getClientIp(request.headers);
      await enforceRateLimit({ scope: "api-v1", identifier: ip, max: 300, windowMs: 60_000 });
      // A tighter limit of one address has its own count, so other calls never use it up.
      if (options.perMinute) await enforceRateLimit({ scope: `api-v1:${new URL(request.url).pathname}`, identifier: ip, max: options.perMinute, windowMs: 60_000 });
      const key = options.open ? null : await verifyApiKey(request);
      const response = await handler(request, context, key);
      if (request.method === "GET" && !response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "private, no-store");
      return withCors(response);
    } catch (error) {
      return withCors(handleApiError(error));
    }
  };
}

/** ?page= and ?limit= (1–100, default 20). */
export function paging(request: Request, fallback = 20) {
  const url = new URL(request.url);
  const limit = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get("limit") ?? "", 10) || fallback));
  const page = Math.max(1, Number.parseInt(url.searchParams.get("page") ?? "", 10) || 1);
  return { page, limit, skip: (page - 1) * limit, params: url.searchParams };
}

/** A page of a list, with the totals an app needs to show more. */
export const listOf = <T>(items: T[], page: number, limit: number, total: number) =>
  ok({ items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });

export const origin = () => {
  const ctx = getWebsiteContext();
  return (ctx?.url || getEnv().APP_URL).replace(/\/+$/, "");
};

/** "/media/x.webp" → "https://site/media/x.webp"; full addresses stay as they are. */
export const absolute = (path: string | null | undefined) => (path ? (path.startsWith("/") ? `${origin()}${path}` : path) : null);

export const isObjectId = (value: string) => /^[0-9a-f]{24}$/.test(value);
