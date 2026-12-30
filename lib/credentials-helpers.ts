import "server-only";
import type { CredentialDef, CredentialView } from "./credentials-def";
import { encryptSecret } from "./security/crypto";
import { plainText } from "./security/sanitize";

export interface StoredCredentialShape {
  enabled: boolean;
  values: Record<string, string | boolean>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Masks secrets before returning saved credential fields to the admin UI. */
export function buildCredentialView(
  def: CredentialDef,
  stored: StoredCredentialShape,
): CredentialView {
  const values: Record<string, string | boolean> = {};
  const savedSecrets: string[] = [];
  for (const field of def.fields) {
    const value = stored.values[field.name];
    if (field.secret) {
      if (typeof value === "string" && value) savedSecrets.push(field.name);
      values[field.name] = "";
    } else {
      values[field.name] =
        field.type === "switch" ? value === true : typeof value === "string" ? value : "";
    }
  }
  return { enabled: stored.enabled, values, savedSecrets };
}

/** Validates user input, encrypts changed secrets, and guards against endpoint-swap secret leaks. */
export function validateAndMergeCredential(
  def: CredentialDef,
  current: StoredCredentialShape,
  input: unknown,
):
  | { ok: true; stored: StoredCredentialShape }
  | { ok: false; message: string; errors?: Record<string, string> } {
  if (!isRecord(input)) return { ok: false, message: "Nothing to save." };
  const enabled = input.enable === true;
  const typed = isRecord(input.values) ? input.values : {};

  // Do not carry over an existing secret if the target host/endpoint URL changed.
  const endpointChanged = def.fields.some(
    (field) =>
      (field.type === "url" || field.name === "host" || field.name === "base_url") &&
      String(typed[field.name] ?? "").trim() !== String(current.values[field.name] ?? "").trim(),
  );

  const values: Record<string, string | boolean> = {};
  const errors: Record<string, string> = {};

  for (const field of def.fields) {
    if (field.type === "switch") {
      values[field.name] = typed[field.name] === true;
      continue;
    }
    const text = String(typed[field.name] ?? "")
      .trim()
      .slice(0, 2000);
    if (field.secret) {
      const saved =
        typeof current.values[field.name] === "string" ? (current.values[field.name] as string) : "";
      values[field.name] = text ? encryptSecret(text) : endpointChanged ? "" : saved;
      if (enabled && field.required && !values[field.name]) {
        errors[field.name] =
          saved && endpointChanged
            ? `The address changed, so enter the ${field.label.toLowerCase()} again.`
            : `Enter the ${field.label.toLowerCase()}.`;
      }
      continue;
    }
    const items = text.split(/[\s,;]+/).filter(Boolean);
    if (field.type === "select" && text && !(field.options ?? []).some((option) => option.value === text))
      errors[field.name] = "Choose from the list.";
    else if (field.check === "emails" && items.some((item) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(item)))
      errors[field.name] = "Enter email addresses separated by commas.";
    else if (field.check === "phones" && items.some((item) => !/^\+\d{7,15}$/.test(item)))
      errors[field.name] = "Write numbers with the country code, like +919876543210.";
    else if (text && field.type === "number" && !/^\d{1,5}$/.test(text))
      errors[field.name] = "Enter a number.";
    else if (text && field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text))
      errors[field.name] = "Enter a valid email address.";
    else if (text && field.type === "url" && !/^https?:\/\/[^\s]+$/i.test(text))
      errors[field.name] = "Enter a full address starting with https://";
    else if (enabled && field.required && !text)
      errors[field.name] = `Enter the ${field.label.toLowerCase()}.`;
    values[field.name] = plainText(text);
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, message: "Please correct the highlighted fields.", errors };
  }
  return { ok: true, stored: { enabled, values } };
}
