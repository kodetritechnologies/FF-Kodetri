"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { AiError } from "@/lib/ai";
import { askDashboard } from "@/lib/ai-dashboard/ask";
import { allowedDatasets, CHARTS, cleanSpec, describeSpec, runSpec, SpecError, type Chart, type QueryResult, type QuerySpec } from "@/lib/ai-dashboard/query";
import { authorize, getCurrentAdmin } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { plainText } from "@/lib/security/sanitize";
import { getSite } from "@/lib/site";
import { AiWidget } from "@/models/AiWidget";

type Fail = { ok: false; message: string };
export interface Answer {
  spec: QuerySpec;
  description: string;
  result: QueryResult;
}

const isId = (value: string) => /^[0-9a-f]{24}$/.test(value);
const WIDTHS = [4, 6, 12];

async function context() {
  const actor = await authorize("Dashboard", "view");
  const admin = actor ? await getCurrentAdmin() : null;
  if (!actor || !admin) return null;
  return { actor, allowed: allowedDatasets((module) => can(admin.access, module, "view")), timeZone: (await getSite())?.timezone ?? "UTC" };
}

function failure(error: unknown): Fail {
  if (error instanceof AiError || error instanceof SpecError) return { ok: false, message: error.message };
  if ((error as Error)?.name === "MongoServerError" && /time limit/i.test((error as Error).message)) return { ok: false, message: "This question took too long to answer. Try a shorter date range." };
  throw error;
}

/** Runs a checked plan and describes it. */
async function answer(spec: QuerySpec, timeZone: string): Promise<Answer> {
  return { spec, description: describeSpec(spec), result: await runSpec(spec, timeZone, new Date()) };
}

/** "Ask": the AI writes a plan, the server checks and runs it. Nothing is saved yet. */
export async function askAction(prompt: string, chart: string): Promise<({ ok: true } & Answer) | Fail> {
  const ctx = await context();
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  const question = plainText(String(prompt ?? "")).trim().slice(0, 1000);
  if (question.length < 3) return { ok: false, message: "Type a question first, for example “Visitors per day in the last 30 days”." };
  if (ctx.allowed.length === 0) return { ok: false, message: "You do not have permission to see any data." };
  try {
    const spec = await askDashboard({ prompt: question, chart: (CHARTS as readonly string[]).includes(chart) ? (chart as Chart) : "auto", allowed: ctx.allowed, adminId: ctx.actor.id, timeZone: ctx.timeZone, now: new Date() });
    return { ok: true, ...(await answer(spec, ctx.timeZone)) };
  } catch (error) {
    return failure(error);
  }
}

/** "Save to dashboard". */
export async function saveWidgetAction(input: { prompt: string; spec: unknown; width: number }): Promise<{ ok: true; id: string; message: string } | Fail> {
  const ctx = await context();
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  try {
    const spec = cleanSpec(input?.spec, ctx.allowed);
    await connectDb();
    const last = await AiWidget.findOne({ admin: ctx.actor.id }).sort({ position: -1 }).select("position").lean();
    const widget = await new AiWidget({
      admin: ctx.actor.id,
      title: spec.title,
      prompt: plainText(String(input?.prompt ?? "")).slice(0, 1000),
      spec,
      width: WIDTHS.includes(Number(input?.width)) ? Number(input.width) : 6,
      position: (last?.position ?? -1) + 1,
    }).save();
    await logActivity({ module: "Dashboard", action: "created", actorId: ctx.actor.id, actorName: ctx.actor.name, targetId: String(widget._id), summary: `Added AI dashboard card "${spec.title}"` });
    revalidatePath("/admin/ai-dashboard");
    return { ok: true, id: String(widget._id), message: "Added to your dashboard." };
  } catch (error) {
    return failure(error);
  }
}

/** Edit: title, chart and size; a changed question asks the AI again. */
export async function updateWidgetAction(id: string, input: { title: string; chart: string; width: number; prompt: string }): Promise<{ ok: true; message: string } | Fail> {
  const ctx = await context();
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(String(id))) return { ok: false, message: "Card not found." };
  await connectDb();
  const widget = await AiWidget.findOne({ _id: id, admin: ctx.actor.id });
  if (!widget) return { ok: false, message: "Card not found." };
  try {
    const prompt = plainText(String(input?.prompt ?? "")).trim().slice(0, 1000);
    const chart = (CHARTS as readonly string[]).includes(String(input?.chart)) ? (String(input.chart) as Chart) : "auto";
    let spec: QuerySpec;
    if (prompt && prompt !== widget.prompt) {
      spec = await askDashboard({ prompt, chart, allowed: ctx.allowed, adminId: ctx.actor.id, timeZone: ctx.timeZone, now: new Date() });
      widget.prompt = prompt;
    } else spec = cleanSpec({ ...(widget.spec as object), ...(chart !== "auto" ? { chart } : {}) }, ctx.allowed);
    const title = plainText(String(input?.title ?? "")).trim().slice(0, 80);
    spec.title = title || spec.title;
    widget.spec = spec;
    widget.title = spec.title;
    if (WIDTHS.includes(Number(input?.width))) widget.width = Number(input.width);
    widget.updated_at = new Date();
    widget.markModified("spec");
    await widget.save();
    revalidatePath("/admin/ai-dashboard");
    return { ok: true, message: "Card updated." };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteWidgetAction(id: string): Promise<{ ok: true; message: string } | Fail> {
  const ctx = await context();
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(String(id))) return { ok: false, message: "Card not found." };
  await connectDb();
  const removed = await AiWidget.findOneAndDelete({ _id: id, admin: ctx.actor.id }).lean();
  if (!removed) return { ok: false, message: "Card not found." };
  await logActivity({ module: "Dashboard", action: "deleted", actorId: ctx.actor.id, actorName: ctx.actor.name, targetId: id, summary: `Removed AI dashboard card "${removed.title}"` });
  revalidatePath("/admin/ai-dashboard");
  return { ok: true, message: "Card removed." };
}

/** Moves a card one place earlier (-1) or later (1). */
export async function moveWidgetAction(id: string, direction: number): Promise<{ ok: true } | Fail> {
  const ctx = await context();
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  await connectDb();
  const list = await AiWidget.find({ admin: ctx.actor.id }).sort({ position: 1, created_at: 1 }).select("_id").lean();
  const index = list.findIndex((row) => String(row._id) === String(id));
  const target = index + (direction < 0 ? -1 : 1);
  if (index < 0 || target < 0 || target >= list.length) return { ok: true };
  [list[index], list[target]] = [list[target], list[index]];
  await AiWidget.bulkWrite(list.map((row, position) => ({ updateOne: { filter: { _id: row._id }, update: { $set: { position } } } })));
  revalidatePath("/admin/ai-dashboard");
  return { ok: true };
}

/** "Refresh" on a card. Saved cards run without the AI. */
export async function runWidgetAction(id: string): Promise<({ ok: true } & Answer) | Fail> {
  const ctx = await context();
  if (!ctx) return { ok: false, message: "You do not have permission to do this." };
  if (!isId(String(id))) return { ok: false, message: "Card not found." };
  await connectDb();
  const widget = await AiWidget.findOne({ _id: id, admin: ctx.actor.id }).lean();
  if (!widget) return { ok: false, message: "Card not found." };
  try {
    return { ok: true, ...(await answer(cleanSpec(widget.spec, ctx.allowed), ctx.timeZone)) };
  } catch (error) {
    return failure(error);
  }
}
