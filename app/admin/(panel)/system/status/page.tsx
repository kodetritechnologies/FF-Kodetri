import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { getSite } from "@/lib/site";
import { systemStatus } from "@/lib/system/status";
import { LiveStatus } from "./live-status";

export const metadata: Metadata = { title: "System Status" };
export const dynamic = "force-dynamic";

export default async function SystemStatusPage() {
  await requirePermission("System", "view");
  return <LiveStatus initial={await systemStatus()} timezone={(await getSite())?.timezone ?? "UTC"} />;
}
