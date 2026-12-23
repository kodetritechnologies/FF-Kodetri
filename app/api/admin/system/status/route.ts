import { getCurrentAdmin } from "@/lib/auth/current";
import { fail, ok, route } from "@/lib/http/response";
import { can } from "@/lib/permissions";
import { systemStatus } from "@/lib/system/status";

/** System Status polls this every few seconds. */
export const GET = route(async () => {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "System", "view")) return fail("You do not have permission to do this.", 403, "forbidden");
  return ok(await systemStatus(), { headers: { "Cache-Control": "no-store" } });
});
