import fs from "node:fs/promises";
import { getCurrentAdmin } from "@/lib/auth/current";
import { deletedZipPath } from "@/lib/data-sync/wipe";
import { can } from "@/lib/permissions";

/** Downloads the backup kept when data was deleted (?id=). */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "DataTools", "view")) return new Response("Not allowed", { status: 403 });
  const id = new URL(request.url).searchParams.get("id") ?? "";
  const file = await deletedZipPath(id);
  const bytes = file ? await fs.readFile(file).catch(() => null) : null;
  if (!bytes) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="deleted-data-${id}.zip"`, "Cache-Control": "no-store" } });
}
