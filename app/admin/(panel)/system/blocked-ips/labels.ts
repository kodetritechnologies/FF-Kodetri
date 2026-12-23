/** What each rate limit protects, in words, for Blocked IPs. */
export const LIMIT_LABELS: Record<string, string> = {
  "admin-login": "Admin sign-in (password)",
  "admin-forgot": "Admin forgot password",
  "admin-code-ip": "Sign-in code requests (per IP)",
  "admin-code-email": "Sign-in code requests (per email)",
  "admin-code-verify": "Sign-in code checks",
  "admin-2fa": "Two-factor code checks",
  ai: "AI Generate (per admin)",
  "api-v1": "Public API",
  "api-form": "Form sending through the API",
  form: "Website forms",
  inquiry: "Website contact form",
  "module-api": "Module API (reading)",
  "module-api-write": "Module API (writing)",
  track: "Visitor tracking",
};

export const limitLabel = (scope: string) => LIMIT_LABELS[scope] ?? scope;
