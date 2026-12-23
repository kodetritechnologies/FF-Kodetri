"use server";

import { logActivity } from "@/lib/activity";
import { getCurrentAdmin } from "@/lib/auth/current";
import { cleanFolder, deleteFiles, listFolder, type DeleteOutcome, type Listing } from "@/lib/files";
import { can } from "@/lib/permissions";

const EMPTY: Listing = { folders: [], files: [], page: 1, hasMore: false, total: 0 };

/**
 * Lists a folder of the file library. Any signed-in admin may browse it, because every form
 * with an image field needs the picker.
 */
export async function listFilesAction(input: {
  folder: string;
  page: number;
  search: string;
}): Promise<{ ok: boolean; error?: string; listing: Listing }> {
  const admin = await getCurrentAdmin();
  if (!admin) return { ok: false, error: "Your session has ended. Please sign in again.", listing: EMPTY };

  const folder = cleanFolder(String(input?.folder ?? ""));
  if (folder === null) return { ok: false, error: "Folder not found", listing: EMPTY };
  const page = Number.isInteger(input?.page) && input.page > 0 ? Math.min(input.page, 500) : 1;

  return { ok: true, listing: await listFolder(folder, page, String(input?.search ?? "")) };
}

export async function deleteFilesAction(ids: string[]): Promise<{ ok: boolean; error?: string; outcome?: DeleteOutcome }> {
  const admin = await getCurrentAdmin();
  if (!admin || !can(admin.access, "File", "delete")) {
    return { ok: false, error: "You do not have permission to delete files." };
  }
  const clean = [...new Set(Array.isArray(ids) ? ids : [])].filter((id) => /^[0-9a-f]{24}$/.test(String(id)));
  if (clean.length === 0) return { ok: false, error: "No file selected" };
  if (clean.length > 100) return { ok: false, error: "Select at most 100 files at a time." };

  const outcome = await deleteFiles(clean);
  if (outcome.deleted.length > 0) {
    await logActivity({
      module: "File",
      action: "deleted",
      actorId: admin.id,
      actorName: admin.name,
      summary: `Deleted ${outcome.deleted.length} file(s)`,
    });
  }
  return { ok: true, outcome };
}
