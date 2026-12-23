"use server";

import { authorize } from "@/lib/auth/current";
import { liveReport, type LiveReport } from "@/lib/analytics/stats";

/** The Live Traffic screen asks for this every few seconds. */
export async function liveTrafficAction(): Promise<LiveReport | null> {
  if (!(await authorize("Analytics", "view"))) return null;
  return liveReport();
}
