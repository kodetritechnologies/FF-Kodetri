import { headers } from "next/headers";
import { getClientIp } from "./request";

/** IP and browser of the current request, for use in Server Actions and Server Components. */
export async function getRequestMeta(): Promise<{ ip: string; userAgent: string }> {
  const list = await headers();
  return {
    ip: getClientIp(list),
    userAgent: (list.get("user-agent") || "").slice(0, 300),
  };
}
