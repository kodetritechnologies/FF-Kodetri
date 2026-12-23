import { logActivity } from "@/lib/activity";
import { getCurrentAdmin } from "@/lib/auth/current";
import {
  MAX_FILES_PER_UPLOAD,
  cleanFolder,
  isDateFolder,
  saveUpload,
  todayFolder,
  type FileItem,
} from "@/lib/files";
import { assertSameOrigin } from "@/lib/http/request";
import { fail, ok, route } from "@/lib/http/response";
import { can } from "@/lib/permissions";

/** Uploads files into a date folder of the library. Field "folder" + repeated field "files". */
export const POST = route(async (request: Request) => {
  assertSameOrigin(request);
  const admin = await getCurrentAdmin();
  if (!admin) return fail("Your session has ended. Please sign in again.", 401, "unauthorized");
  if (!can(admin.access, "File", "create"))
    return fail("You do not have permission to upload files.", 403, "forbidden");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail(
      "The upload was too large or was cut off. Try fewer or smaller files.",
      413,
      "too_large",
    );
  }

  const folder = cleanFolder(String(form.get("folder") ?? ""));
  if (folder === null || !isDateFolder(folder)) {
    return fail(
      `Files can only be uploaded to a date folder. Expected format: YYYY/MM/DD (for example ${todayFolder()}).`,
      400,
      "invalid_folder",
    );
  }

  const files = form.getAll("files").filter((entry): entry is File => entry instanceof File);
  if (files.length === 0) return fail("No file was received.", 400, "no_files");
  if (files.length > MAX_FILES_PER_UPLOAD) {
    return fail(`Upload at most ${MAX_FILES_PER_UPLOAD} files at a time.`, 400, "too_many");
  }

  const uploaded: FileItem[] = [];
  const rejected: Array<{ name: string; reason: string }> = [];
  for (const file of files) {
    try {
      uploaded.push(await saveUpload(file, folder, admin.id));
    } catch (error) {
      rejected.push({ name: file.name, reason: (error as Error).message || "Could not be saved" });
    }
  }

  if (uploaded.length > 0) {
    await logActivity({
      module: "File",
      action: "uploaded",
      actorId: admin.id,
      actorName: admin.name,
      summary: `Uploaded ${uploaded.length} file(s) to /${folder}`,
    });
  }
  return ok({ uploaded, rejected, folder }, { status: 201 });
});
