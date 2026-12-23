import { getCurrentAdmin } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import { EditorError, readBytes } from "@/lib/theme-editor/files";

/** Code Editor → Download: one theme file as it is on disk. */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "ThemeEditor", "view")) return new Response("Not allowed", { status: 403 });
  const ctx = await resolveWebsiteContext();
  const params = new URL(request.url).searchParams;
  try {
    const { name, bytes } = readBytes(params.get("theme") ?? "", params.get("path") ?? "", ctx?.websiteId ?? null);
    return new Response(new Uint8Array(bytes), {
      headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${name.replace(/"/g, "")}"`, "Cache-Control": "no-store" },
    });
  } catch (error) {
    return new Response(error instanceof EditorError ? error.message : "File not found.", { status: 404 });
  }
}
