import "server-only";
import { activeCredential } from "@/lib/credentials";
import { createLogger } from "@/lib/logger";
import { checkRateLimit } from "@/lib/security/rate-limit";
import { getSocialLinks } from "@/lib/site-settings";
import { getSite, getSiteUrl } from "@/lib/site";
import { getWebsiteSettings } from "@/lib/website-settings";

const logger = createLogger("ai");
const TIMEOUT_MS = 90_000;

/** A problem worth showing to the admin as it is. */
export class AiError extends Error {}

const BASES: Record<string, string> = {
  openai: "https://api.openai.com/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  ollama: "http://localhost:11434/v1",
};

/** Is an AI provider set up and switched on under Credentials Setting? */
export async function aiReady(): Promise<boolean> {
  return Boolean(await activeCredential("ai").catch(() => null));
}

/**
 * One request to the AI provider from Credentials Setting: a system prompt and the admin's
 * prompt in, text out. Anthropic uses its Messages API; the others the OpenAI chat format.
 * Each admin may ask 30 times in 10 minutes.
 */
export async function aiComplete(input: { system: string; prompt: string; maxTokens?: number; adminId: string }): Promise<string> {
  const config = await activeCredential("ai").catch(() => null);
  if (!config) throw new AiError("AI is not set up. Switch it on under the gear icon → Credentials Setting → AI.");
  const limit = await checkRateLimit({ scope: "ai", identifier: input.adminId, max: 30, windowMs: 10 * 60 * 1000 });
  if (!limit.allowed) throw new AiError("Too many AI requests. Try again in a few minutes.");
  const provider = String(config.provider || "openai");
  const model = String(config.model || "");
  const key = String(config.api_key || "");
  if (!model) throw new AiError("Choose an AI model under Credentials Setting → AI.");
  const maxTokens = input.maxTokens ?? 4000;
  try {
    if (provider === "anthropic") {
      if (!key) throw new AiError("Enter the Anthropic API key under Credentials Setting → AI.");
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model, max_tokens: maxTokens, system: input.system, messages: [{ role: "user", content: input.prompt }] }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const data = (await response.json().catch(() => ({}))) as { content?: Array<{ type: string; text?: string }>; error?: { message?: string } };
      if (!response.ok) throw new AiError(`The AI provider answered: ${data.error?.message ?? response.status}`);
      return (data.content ?? []).filter((part) => part.type === "text").map((part) => part.text ?? "").join("").trim();
    }
    const base = String(config.host || BASES[provider] || "").replace(/\/+$/, "");
    if (!base) throw new AiError("Enter the Host URL under Credentials Setting → AI.");
    const response = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ model, max_tokens: maxTokens, messages: [{ role: "system", content: input.system }, { role: "user", content: input.prompt }] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const data = (await response.json().catch(() => ({}))) as { choices?: Array<{ message?: { content?: string } }>; error?: { message?: string } | string };
    if (!response.ok) throw new AiError(`The AI provider answered: ${typeof data.error === "string" ? data.error : (data.error?.message ?? response.status)}`);
    return String(data.choices?.[0]?.message?.content ?? "").trim();
  } catch (error) {
    if (error instanceof AiError) throw error;
    logger.error("AI request failed", error);
    if ((error as Error).name === "TimeoutError") throw new AiError("The AI provider took too long. Please try again.");
    throw new AiError("Could not reach the AI provider. Check the settings under Credentials Setting → AI.");
  }
}

/** The JSON object or array in an answer, also when the model wrapped it in ``` fences or text. */
export function readJson<T>(text: string): T {
  const clean = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
  try {
    return JSON.parse(clean) as T;
  } catch {
    const start = clean.search(/[[{]/);
    const end = Math.max(clean.lastIndexOf("}"), clean.lastIndexOf("]"));
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(clean.slice(start, end + 1)) as T;
      } catch {
        // fall through
      }
    }
    throw new AiError("The AI answer could not be read. Please try again.");
  }
}

/** The website facts every prompt gets, so drafts use the right name, address, logo and links. */
export async function brandContext(): Promise<string> {
  const [site, settings, social, base] = await Promise.all([getSite(), getWebsiteSettings().catch(() => null), getSocialLinks().catch(() => []), getSiteUrl()]);
  const logos = (settings?.store_logo ?? {}) as Record<string, string | undefined>;
  const logo = logos.primary_logo || logos.header_logo_light || "";
  return [
    `Website name: ${site?.name ?? "Our website"}`,
    `Website address: ${base}`,
    logo ? `Logo image address: ${logo.startsWith("http") ? logo : `${base}${logo}`}` : "",
    social.length ? `Social links: ${social.map((item) => `${item.name}: ${item.link}`).join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
