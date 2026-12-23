import crypto from "crypto";

/** A random URL-safe token for cookies and emailed links. */
export function newToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("base64url");
}

/** Tokens are stored hashed, so a database leak does not hand out working tokens. */
export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
