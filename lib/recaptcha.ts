import "server-only";
import { createLogger } from "@/lib/logger";
import { recaptchaKeys } from "./credentials";

const logger = createLogger("recaptcha");

/** Lowest reCAPTCHA v3 score accepted (0 = surely a bot, 1 = surely a person). */
const MIN_SCORE = 0.5;

/**
 * Checks a reCAPTCHA v3 token when reCAPTCHA is switched on. Returns true when it is off.
 * If Google cannot be reached the message is let through, so an outage never blocks real visitors.
 */
export async function verifyRecaptcha(token: unknown, ip: string | null): Promise<boolean> {
  const keys = await recaptchaKeys();
  if (!keys) return true;
  if (typeof token !== "string" || token.length < 20 || token.length > 4000) return false;
  try {
    const body = new URLSearchParams({ secret: keys.secretKey, response: token });
    if (ip) body.set("remoteip", ip);
    const response = await fetch("https://www.google.com/recaptcha/api/siteverify", { method: "POST", body, signal: AbortSignal.timeout(5000) });
    const result = (await response.json()) as { success?: boolean; score?: number; action?: string; "error-codes"?: string[] };
    if (!result.success) {
      logger.warn("reCAPTCHA refused a message", { codes: result["error-codes"] });
      return false;
    }
    return (result.score ?? 1) >= MIN_SCORE;
  } catch (error) {
    logger.error("reCAPTCHA could not be checked; the message was accepted", error);
    return true;
  }
}
