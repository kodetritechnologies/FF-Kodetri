import "server-only";
import { plainText } from "@/lib/security/sanitize";

export const ROBOTS_OPTIONS = ["index, follow", "noindex, follow", "index, nofollow", "noindex, nofollow"];

/**
 * The advanced SEO fields of a page or blog form: focus keyword, robots, canonical address and
 * schema markup. Returns the values to save, or field errors.
 */
export function readAdvancedSeo(formData: FormData): { values: { focus_keyword: string; robots_meta: string; canonical_url: string; schema_markup: string }; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const focus = plainText(String(formData.get("focus_keyword") ?? "")).slice(0, 100);
  const robots = String(formData.get("robots_meta") ?? "index, follow");
  const canonical = String(formData.get("canonical_url") ?? "").trim().slice(0, 500);
  if (canonical && !/^(https?:\/\/[^\s"<>]+|\/[^\s"<>]*)$/i.test(canonical)) errors.canonical_url = "Enter a full address (https://…) or a path starting with /";
  let schema = String(formData.get("schema_markup") ?? "").trim();
  if (schema) {
    if (schema.length > 20000) errors.schema_markup = "Schema markup can be up to 20,000 characters.";
    else
      try {
        const parsed = JSON.parse(schema) as unknown;
        if (typeof parsed !== "object" || parsed === null) throw new Error();
        schema = JSON.stringify(parsed);
      } catch {
        errors.schema_markup = "This is not valid JSON-LD (it must be a JSON object or a list of objects).";
      }
  }
  return {
    values: { focus_keyword: focus, robots_meta: ROBOTS_OPTIONS.includes(robots) ? robots : "index, follow", canonical_url: canonical, schema_markup: schema },
    errors,
  };
}
