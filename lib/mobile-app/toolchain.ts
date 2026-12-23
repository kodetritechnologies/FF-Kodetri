import "server-only";
import { existsSync } from "fs";
import os from "os";
import path from "path";
import { siteDataDir } from "@/lib/data-dir";
import { getWebsiteContext, resolveWebsiteContext } from "@/lib/tenant/context";

/** Where the build tools are on this server. Environment variables win; then the usual places. */
export interface Toolchain {
  flutter: string | null;
  androidHome: string | null;
  javaHome: string | null;
  keytool: string | null;
}

const first = (paths: Array<string | undefined>) => paths.find((item) => !!item && existsSync(item)) ?? null;

function onPath(name: string): string | null {
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    const file = path.join(dir, name);
    if (dir && existsSync(file)) return file;
  }
  return null;
}

export function findToolchain(): Toolchain {
  const home = os.homedir();
  const flutter = first([process.env.FLUTTER_BIN, path.join(home, "sdk/flutter/bin/flutter"), path.join(home, "flutter/bin/flutter"), "/opt/flutter/bin/flutter", "/usr/local/flutter/bin/flutter", "/snap/bin/flutter"]) ?? onPath("flutter");
  const androidHome = first([process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, path.join(home, "Android/Sdk"), "/opt/android-sdk", "/usr/lib/android-sdk"]);
  const javaHome = first([process.env.JAVA_HOME, "/opt/android-studio/jbr", "/usr/lib/jvm/java-21-openjdk-amd64", "/usr/lib/jvm/java-17-openjdk-amd64"]);
  const keytool = (javaHome && first([path.join(javaHome, "bin/keytool")])) ?? onPath("keytool");
  return { flutter, androidHome, javaHome, keytool };
}

/** The environment a build runs with: the tools on PATH, no colours, no analytics. */
export function buildEnv(tools: Toolchain): NodeJS.ProcessEnv {
  const extra = [tools.flutter && path.dirname(tools.flutter), tools.javaHome && path.join(tools.javaHome, "bin")].filter(Boolean);
  return {
    ...process.env,
    PATH: [...extra, process.env.PATH ?? ""].join(path.delimiter),
    ...(tools.androidHome ? { ANDROID_HOME: tools.androidHome, ANDROID_SDK_ROOT: tools.androidHome } : {}),
    ...(tools.javaHome ? { JAVA_HOME: tools.javaHome } : {}),
    CI: "true",
    FLUTTER_SUPPRESS_ANALYTICS: "true",
    NO_COLOR: "1",
  };
}

/** The Flutter app source shipped with the project. */
export const templateDir = () => path.join(/* turbopackIgnore: true */ process.cwd(), "mobile-app");
/** Builds, signing key and the web preview live here per website (never in public/). */
export const dataDir = (...parts: string[]) => {
  const siteId = getWebsiteContext()?.websiteId;
  return siteId
    ? siteDataDir(siteId, "mobile-app", ...parts)
    : path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "mobile-app", ...parts);
};

export async function resolveMobileDataDir(...parts: string[]): Promise<string> {
  const ctx = await resolveWebsiteContext();
  return ctx
    ? siteDataDir(ctx.websiteId, "mobile-app", ...parts)
    : path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "mobile-app", ...parts);
}
