import { type Instrumentation } from "next";

/** Runs once when the server starts. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { initFileLogging, createLogger, logServerStartup } = await import("@/lib/logger");
  initFileLogging();

  const logger = createLogger("server");
  const started = Date.now();
  logServerStartup("starting");

  const { isInstalled } = await import("@/lib/install/state");
  if (!isInstalled()) {
    logServerStartup("ready", {
      installed: false,
      durationMs: Date.now() - started,
    });
    return;
  }
  if (process.env.VERCEL) {
    logServerStartup("ready", {
      installed: true,
      durationMs: Date.now() - started,
      scheduler: false,
    });
    return;
  }
  void (async () => {
    try {
      const { connectDb } = await import("@/lib/db");
      await connectDb();
      const { ensurePlatformBootstrapped } = await import("@/lib/platform/bootstrap");
      await ensurePlatformBootstrapped();
      const { ensureRedirectFile } = await import("@/lib/redirects");
      await ensureRedirectFile();
      const { ensureBlockedIpFile } = await import("@/lib/system/blocked");
      await ensureBlockedIpFile();
      const { ensureRequestLogFile } = await import("@/lib/request-log/store");
      await ensureRequestLogFile();
      const { ensureThemeChoiceFile } = await import("@/lib/theme/choice");
      await ensureThemeChoiceFile();
    } catch (error) {
      logger.error(
        "Could not prepare the start-up files (bootstrap, redirects, blocked IPs, traffic log, theme)",
        error,
      );
    }
    const { startScheduler } = await import("@/lib/jobs/scheduler");
    startScheduler();
    logServerStartup("ready", {
      installed: true,
      durationMs: Date.now() - started,
      scheduler: true,
    });
  })();
}

/** Captures unhandled Next.js server errors (RSC renders, route handlers, actions, proxy) into `logs/server.log`. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { createLogger } = await import("@/lib/logger");
  const logger = createLogger("next");
  const message = err instanceof Error ? err.message : String(err);
  const digest =
    typeof err === "object" && err !== null && "digest" in err
      ? String((err as { digest?: unknown }).digest)
      : undefined;
  logger.error(`Request error on ${request.method} ${request.path}: ${message}`, {
    digest,
    routePath: context.routePath,
    routeType: context.routeType,
    routerKind: context.routerKind,
    error: err instanceof Error ? { name: err.name, message: err.message, stack: err.stack } : message,
  });
};
