"use server";

import { promises as fs } from "fs";
import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { enqueue } from "@/lib/jobs/queue";
import { artifactPath, BUILD_KINDS, buildReadiness, cancelBuild, type BuildKind, type ReadinessCheck } from "@/lib/mobile-app/builder";
import { previewState } from "@/lib/mobile-app/preview";
import { getMobileSettings, takeVersionCode } from "@/lib/mobile-app/settings";
import { MobileAppBuild } from "@/models/MobileAppBuild";

const kindOf = (value: unknown): BuildKind => (value === "release" || value === "release-apk" ? value : "debug");

/** The "Build Readiness Check" window. */
export async function readinessAction(kind: string): Promise<{ ok: boolean; checks: ReadinessCheck[]; ready: boolean }> {
  if (!(await authorize("MobileApp", "view"))) return { ok: false, checks: [], ready: false };
  const checks = await buildReadiness(kindOf(kind));
  return { ok: true, checks, ready: checks.every((check) => check.ok || check.optional) };
}

/** "Submit Build": queues a build; the next version code is taken now so two builds never share one. */
export async function createBuildAction(kind: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("MobileApp", "create");
  if (!actor) return { ok: false, message: "You do not have permission to build the app." };
  const chosen = kindOf(kind);
  const checks = await buildReadiness(chosen);
  const missing = checks.filter((check) => !check.ok && !check.optional);
  if (missing.length) return { ok: false, message: `Not ready yet: ${missing.map((check) => check.label).join(", ")}.` };
  await connectDb();
  if ((await MobileAppBuild.countDocuments({ status: { $in: ["pending", "processing"] } })) >= 3) return { ok: false, message: "Three builds are already waiting. Please wait for them to finish." };
  const settings = await getMobileSettings();
  const spec = BUILD_KINDS[chosen];
  const build = await new MobileAppBuild({ type: spec.type, format: spec.format, app_name: settings.app_name, package_name: settings.package_name, version_name: settings.version_name, version_code: await takeVersionCode(), created_by: actor.id, created_by_name: actor.name }).save();
  await enqueue("mobile.build", { id: String(build._id) }, { label: `Mobile app build (${spec.label})`, maxAttempts: 1 });
  await logActivity({ module: "MobileApp", action: "created", actorId: actor.id, actorName: actor.name, targetId: String(build._id), summary: `Mobile app build queued: ${spec.label}, version ${build.version_name} (${build.version_code})` });
  revalidatePath("/admin/mobile-app/builds");
  return { ok: true, message: "The build is in the queue. It usually takes 3 to 10 minutes." };
}

export async function cancelBuildAction(id: string): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("MobileApp", "create");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if (!/^[0-9a-f]{24}$/.test(String(id))) return { ok: false, message: "Build not found." };
  const done = await cancelBuild(id);
  revalidatePath("/admin/mobile-app/builds");
  return done ? { ok: true, message: "The build is being cancelled." } : { ok: false, message: "This build has already finished." };
}

/** Deletes finished builds and their files (running builds must be cancelled first). */
export async function deleteBuildsAction(ids: string[]): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("MobileApp", "delete");
  if (!actor) return { ok: false, message: "You do not have permission to delete builds." };
  const valid = (Array.isArray(ids) ? ids : []).filter((id) => /^[0-9a-f]{24}$/.test(String(id))).slice(0, 200);
  if (!valid.length) return { ok: false, message: "No builds selected." };
  await connectDb();
  const rows = await MobileAppBuild.find({ _id: { $in: valid }, status: { $nin: ["pending", "processing"] } }).select("artifact").lean();
  for (const row of rows) if (row.artifact) await fs.rm(artifactPath(row.artifact), { force: true });
  await MobileAppBuild.deleteMany({ _id: { $in: rows.map((row) => row._id) } });
  await logActivity({ module: "MobileApp", action: "deleted", actorId: actor.id, actorName: actor.name, summary: `${rows.length} mobile app build(s) deleted` });
  revalidatePath("/admin/mobile-app/builds");
  const skipped = valid.length - rows.length;
  return { ok: true, message: `Release build deleted successfully!${skipped ? ` ${skipped} running build(s) were left: cancel them first.` : ""}` };
}

/** Status of the builds shown on screen, for the live update while something is building. */
export async function buildStatusAction(ids: string[]) {
  if (!(await authorize("MobileApp", "view"))) return { builds: [], preview: null };
  await connectDb();
  const rows = await MobileAppBuild.find({ _id: { $in: (Array.isArray(ids) ? ids : []).filter((id) => /^[0-9a-f]{24}$/.test(String(id))).slice(0, 50) } })
    .select("status error size artifact log started_at finished_at")
    .lean();
  const preview = await previewState();
  return {
    builds: rows.map((row) => ({ id: String(row._id), status: row.status, error: row.error, size: row.size, hasFile: !!row.artifact, tail: row.log.slice(-1500), started_at: row.started_at, finished_at: row.finished_at })),
    preview: { status: preview.status, error: preview.error, tail: preview.log.slice(-1500) },
  };
}

export async function buildPreviewAction(): Promise<{ ok: boolean; message: string }> {
  const actor = await authorize("MobileApp", "update");
  if (!actor) return { ok: false, message: "You do not have permission to do this." };
  if ((await previewState()).status === "building") return { ok: false, message: "The preview is already being built." };
  await enqueue("mobile.preview", {}, { label: "Mobile app preview (web build)", maxAttempts: 1 });
  await logActivity({ module: "MobileApp", action: "updated", actorId: actor.id, actorName: actor.name, summary: "Mobile app preview build started" });
  return { ok: true, message: "The preview is being built. It takes a few minutes." };
}
