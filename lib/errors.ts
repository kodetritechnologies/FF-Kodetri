export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(message: string, status = 400, code = "bad_request", details?: unknown) {
    super(message);
    this.name = "AppError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const unauthorized = (message = "Please sign in to continue") =>
  new AppError(message, 401, "unauthorized");

export const forbidden = (message = "You do not have permission to do this") =>
  new AppError(message, 403, "forbidden");

export const notFound = (message = "Not found") => new AppError(message, 404, "not_found");

export const tooManyRequests = (retryAfterSeconds: number) =>
  new AppError("Too many requests. Please try again later.", 429, "rate_limited", {
    retryAfterSeconds,
  });
