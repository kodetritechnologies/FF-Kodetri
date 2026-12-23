import fs from "fs/promises";
import path from "path";
import { getCurrentAdmin } from "@/lib/auth/current";
import { FORM_FILE_TYPES, FORM_UPLOAD_ROOT, resolveFormUploadRoot } from "@/lib/forms/uploads";
import { can } from "@/lib/permissions";
import { resolveWebsiteContext } from "@/lib/tenant/context";

const INLINE = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "application/pdf",
  "video/mp4",
  "audio/mpeg",
  "text/plain",
]);

/** Files visitors uploaded through forms. Only admins who may see submissions can open them. */
export async function GET(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "FormSubmission", "view"))
    return new Response(null, { status: 404 });
  const parts = (await params).path;
  if (parts.length !== 3 || parts.some((part) => !/^[\w.-]+$/.test(part) || part.startsWith(".")))
    return new Response(null, { status: 404 });
  const root = await resolveFormUploadRoot();
  let target = path.join(root, ...parts);
  const type = FORM_FILE_TYPES[path.extname(target).slice(1).toLowerCase()];
  if (!type || !target.startsWith(root + path.sep))
    return new Response(null, { status: 404 });
  let data = await fs.readFile(target).catch(() => null);
  if (!data) {
    const ctx = await resolveWebsiteContext();
    if (ctx?.isDefault) {
      const legacy = path.join(FORM_UPLOAD_ROOT, ...parts);
      if (legacy.startsWith(FORM_UPLOAD_ROOT + path.sep)) {
        data = await fs.readFile(legacy).catch(() => null);
        if (data) target = legacy;
      }
    }
  }
  if (!data) return new Response(null, { status: 404 });
  const download = new URL(request.url).searchParams.has("download") || !INLINE.has(type);
  const name = parts[2].replace(/^[0-9a-f]{16}-/, "");
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": type,
      "Content-Length": String(data.length),
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy":
        "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'; sandbox",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
    },
  });
}
