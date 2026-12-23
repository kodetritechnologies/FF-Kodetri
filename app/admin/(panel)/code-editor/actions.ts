"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import type { Action } from "@/lib/permissions";
import { resolveWebsiteContext } from "@/lib/tenant/context";
import {
  createEntry,
  deleteEntry,
  EditorError,
  fileTree,
  listBackups,
  readBackup,
  readText,
  renameEntry,
  restoreBackup,
  saveText,
  searchTheme,
  uploadFile,
  type BackupEntry,
  type OpenedFile,
  type TreeNode,
} from "@/lib/theme-editor/files";

type Fail = { ok: false; message: string };
const denied: Fail = { ok: false, message: "You do not have permission to do this." };

async function step<T>(
  action: Action,
  work: (actor: { id: string; name: string }, websiteId: string | null) => T | Promise<T>,
): Promise<({ ok: true } & T) | Fail> {
  const actor = await authorize("ThemeEditor", action);
  if (!actor) return denied;
  const ctx = await resolveWebsiteContext();
  try {
    return { ok: true, ...(await work(actor, ctx?.websiteId ?? null)) };
  } catch (error) {
    if (error instanceof EditorError) return { ok: false, message: error.message };
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { ok: false, message: "File not found." };
    throw error;
  }
}

const log = (actor: { id: string; name: string }, action: string, summary: string) =>
  logActivity({ module: "ThemeEditor", action, actorId: actor.id, actorName: actor.name, summary });

const refreshSite = () => revalidatePath("/", "layout");

export async function treeAction(theme: string) {
  return step("view", (_actor, websiteId) => ({ tree: fileTree(String(theme), websiteId) as TreeNode[] }));
}

export async function openFileAction(theme: string, path: string) {
  return step("view", (_actor, websiteId) => ({ file: readText(String(theme), String(path), websiteId) as OpenedFile }));
}

export async function saveFileAction(theme: string, path: string, content: string, version: number | null) {
  return step("update", async (actor, websiteId) => {
    const file = saveText(String(theme), String(path), String(content ?? ""), typeof version === "number" ? version : null, actor.name, websiteId);
    await log(actor, "updated", `Edited theme file ${theme}/${file.path}`);
    refreshSite();
    return { file, message: "File saved successfully!" };
  });
}

export async function createEntryAction(theme: string, folder: string, name: string, type: "file" | "directory") {
  return step("update", async (actor, websiteId) => {
    const created = createEntry(String(theme), String(folder ?? ""), String(name ?? "").trim(), type === "directory" ? "directory" : "file", websiteId);
    await log(actor, "created", `Created theme ${type === "directory" ? "folder" : "file"} ${theme}/${created}`);
    return { path: created, message: `${type === "directory" ? "Folder" : "File"} created.` };
  });
}

export async function renameEntryAction(theme: string, path: string, name: string) {
  return step("update", async (actor, websiteId) => {
    const renamed = renameEntry(String(theme), String(path), String(name ?? "").trim(), actor.name, websiteId);
    await log(actor, "renamed", `Renamed theme file ${theme}/${path} to ${renamed}`);
    refreshSite();
    return { path: renamed, message: "Renamed." };
  });
}

export async function deleteEntryAction(theme: string, path: string) {
  return step("delete", async (actor, websiteId) => {
    deleteEntry(String(theme), String(path), actor.name, websiteId);
    await log(actor, "deleted", `Deleted theme file ${theme}/${path}`);
    refreshSite();
    return { message: "Deleted. A backup is kept for 30 days." };
  });
}

export async function uploadAction(form: FormData) {
  return step("update", async (actor, websiteId) => {
    const theme = String(form.get("theme") ?? "");
    const folder = String(form.get("folder") ?? "");
    const files = form.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
    if (!files.length) throw new EditorError("Choose a file to upload.");
    const saved: string[] = [];
    for (const file of files.slice(0, 20)) saved.push(uploadFile(theme, folder, file.name, Buffer.from(await file.arrayBuffer()), websiteId));
    await log(actor, "uploaded", `Uploaded ${saved.length} file(s) to theme ${theme}/${folder}`);
    return { paths: saved, message: `${saved.length} file(s) uploaded.` };
  });
}

export async function searchAction(theme: string, query: string) {
  return step("view", (_actor, websiteId) => ({ results: searchTheme(String(theme), String(query ?? "").trim().slice(0, 100), websiteId) }));
}

export async function backupsAction(theme: string, path: string) {
  return step("view", (_actor, websiteId) => ({ backups: listBackups(String(theme), String(path), websiteId) as BackupEntry[] }));
}

export async function backupContentAction(theme: string, path: string, id: string) {
  return step("view", (_actor, websiteId) => ({ content: readBackup(String(theme), String(path), String(id), websiteId) }));
}

export async function restoreBackupAction(theme: string, path: string, id: string) {
  return step("update", async (actor, websiteId) => {
    const file = restoreBackup(String(theme), String(path), String(id), actor.name, websiteId);
    await log(actor, "restored", `Restored a backup of theme file ${theme}/${file.path}`);
    refreshSite();
    return { file, message: "Backup restored. The content before it is kept as a backup too." };
  });
}
