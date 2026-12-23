import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { jobsOverview } from "@/lib/jobs/overview";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { JobsScreen } from "./jobs-screen";

export const metadata: Metadata = { title: "Background Jobs" };
export const dynamic = "force-dynamic";

export default async function JobsPage() {
  const admin = await requirePermission("Setting", "view");
  const site = await getSite();
  return <JobsScreen initial={await jobsOverview()} canManage={can(admin.access, "Setting", "update")} timezone={site?.timezone ?? "UTC"} />;
}
