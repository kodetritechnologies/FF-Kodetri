import type { Metadata } from "next";
import { aiReady } from "@/lib/ai";
import { allowedDatasets, cleanSpec, describeSpec, runSpec, SpecError } from "@/lib/ai-dashboard/query";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { getSite } from "@/lib/site";
import { requestNow } from "@/lib/site/now";
import { AiWidget } from "@/models/AiWidget";
import { AiDashboard, type WidgetView } from "./ai-dashboard";

export const metadata: Metadata = { title: "AI Dashboard" };
export const dynamic = "force-dynamic";

export default async function AiDashboardPage() {
  const admin = await requirePermission("Dashboard", "view");
  const allowed = allowedDatasets((module) => can(admin.access, module, "view"));
  const timeZone = (await getSite())?.timezone ?? "UTC";
  await connectDb();
  const rows = await AiWidget.find({ admin: admin.id }).sort({ position: 1, created_at: 1 }).lean();
  const now = requestNow();
  // Saved cards run without the AI: the checked plans are run again on every visit.
  const widgets: WidgetView[] = await Promise.all(
    rows.map(async (row) => {
      const base = { id: String(row._id), title: row.title, prompt: row.prompt, width: row.width };
      try {
        const spec = cleanSpec(row.spec, allowed);
        return { ...base, spec, description: describeSpec(spec), result: await runSpec(spec, timeZone, now), error: "" };
      } catch (error) {
        return { ...base, spec: null, description: "", result: null, error: error instanceof SpecError ? error.message : "This card could not be loaded." };
      }
    }),
  );
  return <AiDashboard widgets={widgets} aiOn={await aiReady()} />;
}
