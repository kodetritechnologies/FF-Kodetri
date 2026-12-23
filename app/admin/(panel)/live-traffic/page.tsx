import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { liveReport } from "@/lib/analytics/stats";
import { LiveTraffic } from "./live-traffic";

export const metadata: Metadata = { title: "Live Traffic" };
export const dynamic = "force-dynamic";

export default async function LiveTrafficPage() {
  await requirePermission("Analytics", "view");
  return <LiveTraffic initial={await liveReport()} />;
}
