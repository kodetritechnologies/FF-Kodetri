import { createReadStream } from "fs";
import { stat } from "fs/promises";
import { Readable } from "stream";
import { getCurrentAdmin } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { resolveArtifactPath } from "@/lib/mobile-app/builder";
import { can } from "@/lib/permissions";
import { MobileAppBuild } from "@/models/MobileAppBuild";

/** GET /api/admin/mobile-app/builds/:id: the finished app file; ?log=1 gives the build log as text. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "MobileApp", "view")) return new Response("Not allowed", { status: 403 });
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) return new Response("Not found", { status: 404 });
  await connectDb();
  const build = await MobileAppBuild.findById(id).lean();
  if (!build) return new Response("Not found", { status: 404 });
  if (new URL(request.url).searchParams.get("log")) return new Response(build.log || "(no output yet)", { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  if (build.status !== "completed" || !build.artifact) return new Response("This build has no file.", { status: 404 });
  const file = await resolveArtifactPath(build.artifact);
  const info = await stat(file).catch(() => null);
  if (!info) return new Response("The build file was removed from the server.", { status: 404 });
  const type = build.format === "aab" ? "application/octet-stream" : "application/vnd.android.package-archive";
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { "Content-Type": type, "Content-Length": String(info.size), "Content-Disposition": `attachment; filename="${build.artifact}"`, "Cache-Control": "no-store" } });
}
