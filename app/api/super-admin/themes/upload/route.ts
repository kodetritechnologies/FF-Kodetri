import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getCurrentSuperAdmin } from "@/lib/platform/auth";
import { normalizeHost } from "@/lib/platform/hosts";
import { assignCategoriesToTheme, resolveValidThemeCategoryIds } from "@/lib/theme/categories";
import { installStarterThemeFromZip, ThemeUploadError } from "@/lib/theme/upload";

export async function POST(request: Request) {
  const superAdmin = await getCurrentSuperAdmin();
  if (!superAdmin) {
    return NextResponse.json(
      { ok: false, message: "Super Admin authentication required." },
      { status: 403 },
    );
  }

  const reqHost =
    request.headers.get("x-platform-host") ||
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host");
  const expectedHost = normalizeHost(reqHost);
  const sourceHeader = request.headers.get("origin") || request.headers.get("referer");
  if (sourceHeader) {
    try {
      const sourceHost = normalizeHost(new URL(sourceHeader).host);
      if (!sourceHost || !expectedHost || sourceHost !== expectedHost) {
        return NextResponse.json({ ok: false, message: "Cross-origin upload is forbidden." }, { status: 403 });
      }
    } catch {
      return NextResponse.json({ ok: false, message: "Invalid request origin." }, { status: 403 });
    }
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ ok: false, message: "Invalid upload payload." }, { status: 400 });
  }

  const files = formData
    .getAll("themes")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);
  if (files.length === 0) {
    return NextResponse.json({ ok: false, message: "Choose at least one .zip theme file to upload." }, { status: 400 });
  }
  if (files.length > 10) {
    return NextResponse.json({ ok: false, message: "Upload at most 10 theme packages at a time." }, { status: 400 });
  }

  const overwrite = formData.get("overwrite") === "true" || formData.get("overwrite") === "on";
  const customId = files.length === 1 ? String(formData.get("themeName") ?? "").trim() : "";
  const validCatIds = await resolveValidThemeCategoryIds(
    formData.getAll("categoryIds").map((entry) => String(entry)),
  );
  if (validCatIds.length === 0) {
    return NextResponse.json(
      { ok: false, message: "Please select a theme category before uploading." },
      { status: 400 },
    );
  }

  const uploaded: Array<{ themeId: string; name: string; version: string; fileCount: number }> = [];
  const errors: string[] = [];

  for (const file of files) {
    try {
      const buf = Buffer.from(await file.arrayBuffer());
      const res = installStarterThemeFromZip({
        zipBuffer: buf,
        fileName: file.name,
        customId,
        overwrite,
      });
      await assignCategoriesToTheme(res.themeId, validCatIds, {
        approvalStatus: "approved",
        approvedBy: superAdmin.email,
      });
      uploaded.push({
        themeId: res.themeId,
        name: res.name,
        version: res.version,
        fileCount: res.fileCount,
      });
    } catch (error) {
      errors.push(error instanceof ThemeUploadError ? error.message : `"${file.name}" failed to upload.`);
    }
  }

  if (uploaded.length > 0) {
    revalidatePath("/", "layout");
    revalidatePath("/super-admin/themes");
    revalidatePath("/admin/register");
    revalidatePath("/admin/theme");
  }

  const ok = uploaded.length > 0 && errors.length === 0;
  const message =
    uploaded.length > 0
      ? `Uploaded starter theme${uploaded.length === 1 ? "" : "s"}: ${uploaded
          .map((u) => `${u.name} (${u.themeId})`)
          .join(", ")}.${errors.length ? ` Warnings: ${errors.join(" ")}` : ""}`
      : errors.join(" ");

  return NextResponse.json({ ok, uploaded, errors, message }, { status: uploaded.length > 0 ? 200 : 400 });
}
