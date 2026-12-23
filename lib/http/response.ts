import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { createLogger } from "@/lib/logger";

const logger = createLogger("api");

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ ok: true, data }, init);
}

export function fail(message: string, status = 400, code = "bad_request", details?: unknown) {
  return NextResponse.json({ ok: false, error: { code, message, details } }, { status });
}

/** Turns any thrown value into the standard error response. */
export function handleApiError(error: unknown) {
  if (error instanceof AppError) {
    const response = fail(error.message, error.status, error.code, error.details);
    const retryAfter = (error.details as { retryAfterSeconds?: number } | undefined)
      ?.retryAfterSeconds;
    if (error.status === 429 && retryAfter) {
      response.headers.set("Retry-After", String(retryAfter));
    }
    return response;
  }
  if (error instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "_";
      if (!fields[key]) fields[key] = issue.message;
    }
    return fail("Please check the highlighted fields", 422, "validation_failed", fields);
  }
  logger.error("Unhandled API error", error);
  return fail("Something went wrong. Please try again.", 500, "internal_error");
}

/** Wraps a route handler so thrown errors always become a clean JSON response. */
export function route<Args extends unknown[]>(
  handler: (...args: Args) => Promise<Response> | Response,
) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await handler(...args);
    } catch (error) {
      return handleApiError(error);
    }
  };
}
