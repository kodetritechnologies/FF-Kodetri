import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { assignCategoriesToTheme, resolveValidThemeCategoryIds } from "@/lib/theme/categories";
import { installThemeFromZip, ThemeUploadError } from "@/lib/theme/upload";

export async function POST(request: Request) {
  const actor = await authorize("Setting", "update");
  if (!actor) {
    return NextResponse.json({ ok: false, message: "You do not have permission to upload themes." }, { status: 403 });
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
      const res = installThemeFromZip({
        zipBuffer: buf,
        fileName: file.name,
        adminId: actor.adminDirId,
        websiteId: actor.websiteId,
        customId,
        overwrite,
      });
      await assignCategoriesToTheme(res.themeId, validCatIds, {
        approvalStatus: "pending",
        uploadedByWebsiteId: actor.websiteId,
        uploadedByAdminEmail: actor.email,
      });
      uploaded.push({
        themeId: res.themeId,
        name: res.name,
        version: res.version,
        fileCount: res.fileCount,
      });
      await logActivity({
        module: "Setting",
        action: "created",
        actorId: actor.id,
        actorName: actor.name,
        summary: `Uploaded theme "${res.name}" (${res.themeId}) — pending Super Admin approval`,
      });
    } catch (error) {
      errors.push(error instanceof ThemeUploadError ? error.message : `"${file.name}" failed to upload.`);
    }
  }

  if (uploaded.length > 0) {
    revalidatePath("/", "layout");
    revalidatePath("/admin/theme");
    revalidatePath("/admin/code-editor");
    revalidatePath("/admin/register");
    revalidatePath("/super-admin/themes");
  }

  const ok = uploaded.length > 0 && errors.length === 0;
  const message =
    uploaded.length > 0
      ? `Uploaded ${uploaded.map((u) => `${u.name} (${u.themeId})`).join(", ")}. Pending Super Admin approval before activation.${errors.length ? ` Warnings: ${errors.join(" ")}` : ""}`
      : errors.join(" ");

  return NextResponse.json({ ok, uploaded, errors, message }, { status: uploaded.length > 0 ? 200 : 400 });
}
