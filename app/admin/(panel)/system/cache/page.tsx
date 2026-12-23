import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { cacheMemoryInfo } from "@/lib/cache";
import { getEnv } from "@/lib/config/env";
import { can } from "@/lib/permissions";
import { redisOverview } from "@/lib/system/redis-browser";
import { CacheManager } from "./cache-manager";

export const metadata: Metadata = { title: "Cache & Redis" };
export const dynamic = "force-dynamic";

export default async function CachePage() {
  const admin = await requirePermission("System", "view");
  const redisOn = getEnv().REDIS_ENABLED;
  const redis = redisOn ? await redisOverview().catch((error: Error) => ({ error: error.message || "Redis is not reachable" })) : null;
  return <CacheManager memory={await cacheMemoryInfo()} redisOn={redisOn} redis={redis} canManage={can(admin.access, "System", "update")} />;
}
