import type { Metadata } from "next";
import { headers } from "next/headers";
import { requirePermission } from "@/lib/auth/current";
import { getClientIp } from "@/lib/http/request";
import { can } from "@/lib/permissions";
import { listLimited } from "@/lib/security/rate-limit";
import { requestNow } from "@/lib/site/now";
import { getBlockedIps } from "@/lib/system/blocked";
import { BlockedLists } from "./blocked-lists";

export const metadata: Metadata = { title: "Blocked IPs" };
export const dynamic = "force-dynamic";

export default async function BlockedIpsPage() {
  const admin = await requirePermission("System", "view");
  const [limited, manual] = await Promise.all([listLimited(), getBlockedIps()]);
  return <BlockedLists limited={limited} manual={manual} canManage={can(admin.access, "System", "update")} ownIp={getClientIp(await headers())} now={requestNow().getTime()} />;
}
