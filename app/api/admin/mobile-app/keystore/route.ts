import { promises as fs } from "fs";
import { logActivity } from "@/lib/activity";
import { getCurrentAdmin } from "@/lib/auth/current";
import { getMobileSettings } from "@/lib/mobile-app/settings";
import { resolveMobileDataDir } from "@/lib/mobile-app/toolchain";
import { can } from "@/lib/permissions";

/** Downloads the release signing key (PKCS12). Admins who may change the app only; every download is logged. */
export async function GET() {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "MobileApp", "update")) return new Response("Not allowed", { status: 403 });
  const settings = await getMobileSettings();
  const body = settings.keystore ? await fs.readFile(await resolveMobileDataDir(settings.keystore.file)).catch(() => null) : null;
  if (!body) return new Response("No signing key yet.", { status: 404 });
  await logActivity({ module: "MobileApp", action: "downloaded", actorId: admin.id, actorName: admin.name, summary: "Signing key downloaded" });
  return new Response(new Uint8Array(body), { headers: { "Content-Type": "application/x-pkcs12", "Content-Disposition": 'attachment; filename="release-key.p12"', "Cache-Control": "no-store" } });
}
