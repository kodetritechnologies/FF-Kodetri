import { getCurrentAdmin } from "@/lib/auth/current";
import { getMobileSettings } from "@/lib/mobile-app/settings";
import { can } from "@/lib/permissions";
import { decryptSecret } from "@/lib/security/crypto";

/** Downloads the stored Firebase config: ?platform=android|ios. */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "MobileApp", "update")) return new Response("Not allowed", { status: 403 });
  const platform = new URL(request.url).searchParams.get("platform") === "ios" ? "ios" : "android";
  const settings = await getMobileSettings();
  const stored = platform === "ios" ? settings.firebase_ios : settings.firebase_android;
  if (!stored) return new Response(`No Firebase configuration found for ${platform}.`, { status: 404 });
  const name = platform === "ios" ? "GoogleService-Info.plist" : "google-services.json";
  return new Response(decryptSecret(stored), { headers: { "Content-Type": platform === "ios" ? "application/xml" : "application/json", "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
}
