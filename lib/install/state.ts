import fs from "fs";
import path from "path";

export const LOCK_FILE = path.join(process.cwd(), ".installed");
export const ENV_FILE = path.join(process.cwd(), ".env.local");

/**
 * True once the install wizard has finished locally (`.installed` exists), or on
 * cloud deployments (such as Vercel) where required environment variables are
 * supplied directly without `.env.local` or a local lock file.
 */
export function isInstalled(): boolean {
  if (fs.existsSync(LOCK_FILE)) return true;
  return (
    !fs.existsSync(ENV_FILE) &&
    Boolean(
      process.env.DB_HOST?.trim() &&
        process.env.DB_NAME?.trim() &&
        (process.env.JWT_SECRET?.length ?? 0) >= 32 &&
        (process.env.COOKIE_SECRET?.length ?? 0) >= 32 &&
        /^[0-9a-f]{64}$/i.test(process.env.ENCRYPTION_KEY ?? ""),
    )
  );
}
