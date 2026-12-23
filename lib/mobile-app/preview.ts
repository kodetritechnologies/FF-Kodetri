import "server-only";
import { existsSync, promises as fs } from "fs";
import path from "path";
import { createLogger } from "@/lib/logger";
import { saveSetting } from "@/lib/settings";
import { connectDb } from "@/lib/db";
import { Setting } from "@/models/Setting";
import { resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";
import { BuildFailure, prepareSource, run } from "./builder";
import { dataDir, findToolchain, resolveMobileDataDir } from "./toolchain";

const logger = createLogger("mobile-preview");
const KEY = "mobile-app-preview";
export const PREVIEW_BASE = "/admin/mobile-app/preview/";

export interface PreviewState {
  status: "none" | "building" | "ready" | "failed";
  started_at: string | null;
  finished_at: string | null;
  error: string;
  log: string;
}

declare global {
  var __mobilePreviewBuild: boolean | undefined;
}

export const previewReady = () => existsSync(path.join(dataDir("web"), "index.html"));
export const resolvePreviewReady = async () => existsSync(path.join(await resolveMobileDataDir("web"), "index.html"));

export async function previewState(): Promise<PreviewState> {
  await connectDb();
  const stored = ((await Setting.findOne({ key: KEY }).lean())?.value ?? {}) as Partial<PreviewState>;
  const ready = await resolvePreviewReady();
  const state: PreviewState = { status: ready ? "ready" : "none", started_at: null, finished_at: null, error: "", log: "", ...stored };
  // A build that was running when the server stopped will never finish.
  const quiet = Date.now() - new Date((stored as { heartbeat_at?: string }).heartbeat_at ?? 0).getTime() > 2 * 60_000;
  if (state.status === "building" && quiet) return { ...state, status: ready ? "ready" : "failed", error: state.error || "The server restarted during the build." };
  return state;
}

/**
 * Builds the app for the web once, for the editor's phone preview. It reads the same API as
 * the real app; the server adds the address and key when it serves index.html.
 */
export async function startPreviewBuild(): Promise<boolean> {
  if (globalThis.__mobilePreviewBuild || (await previewState()).status === "building") return false;
  const ctx = await resolveWebsiteContext();
  if (!ctx) return false;
  globalThis.__mobilePreviewBuild = true;
  let log = "";
  const save = (state: Partial<PreviewState>) =>
    runWithWebsite(ctx, () =>
      saveSetting(KEY, { ...current, ...state, log: log.slice(-60_000), heartbeat_at: new Date().toISOString() }),
    );
  let current: PreviewState = { status: "building", started_at: new Date().toISOString(), finished_at: null, error: "", log: "" };
  await save(current);
  void (async () => {
    const timer = setInterval(() => void save({}).catch(() => {}), 3000);
    try {
      const tools = findToolchain();
      const work = await runWithWebsite(ctx, () => resolveMobileDataDir("work-web"));
      const webOut = await runWithWebsite(ctx, () => resolveMobileDataDir("web"));
      await prepareSource(work);
      await fs.writeFile(path.join(work, "assets/app_config.json"), "{}");
      const append = (text: string) => {
        log = (log + text).slice(-60_000);
      };
      await run(tools, ["pub", "get"], work, append);
      await run(tools, ["build", "web", "--release", `--base-href=${PREVIEW_BASE}`, "--no-web-resources-cdn", "--no-pub"], work, append);
      const output = path.join(work, "build/web");
      if (!existsSync(path.join(output, "index.html"))) throw new BuildFailure("The web build finished without index.html.");
      await fs.rm(webOut, { recursive: true, force: true });
      await fs.cp(output, webOut, { recursive: true });
      current = { ...current, status: "ready", finished_at: new Date().toISOString() };
    } catch (error) {
      if (!(error instanceof BuildFailure)) logger.error("Preview build failed", error);
      current = { ...current, status: "failed", finished_at: new Date().toISOString(), error: (error as Error).message };
    } finally {
      clearInterval(timer);
      globalThis.__mobilePreviewBuild = false;
      await save({}).catch(() => {});
    }
  })();
  return true;
}
