import "server-only";
import { spawn, type ChildProcess } from "child_process";
import { existsSync, promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { createApiKey } from "@/lib/api-v1/keys";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { resolveUploadFile, uploadRoot } from "@/lib/files";
import { createLogger } from "@/lib/logger";
import { decryptSecret, encryptSecret, randomToken } from "@/lib/security/crypto";
import { getWebsiteBaseUrl, getWebsiteContext, resolveWebsiteById, resolveWebsiteContext, runWithWebsite } from "@/lib/tenant/context";
import { ApiKey } from "@/models/ApiKey";
import { MobileAppBuild } from "@/models/MobileAppBuild";
import { firebasePackages, getMobileSettings, PACKAGE_PATTERN, saveMobileSettings, type MobileSettings } from "./settings";
import { buildEnv, dataDir, findToolchain, resolveMobileDataDir, templateDir, type Toolchain } from "./toolchain";

const logger = createLogger("mobile-build");
/** A build taking longer than this is stopped. */
const BUILD_TIMEOUT_MS = 40 * 60 * 1000;
const LOG_LIMIT = 120_000;

declare global {
  var __mobileBuild: { id: string; child: ChildProcess | null; cancelled: boolean } | undefined;
}

export type BuildKind = "debug" | "release" | "release-apk";

export const BUILD_KINDS: Record<BuildKind, { type: "debug" | "release"; format: "apk" | "aab"; label: string }> = {
  debug: { type: "debug", format: "apk", label: "Debug (APK)" },
  "release-apk": { type: "release", format: "apk", label: "Release (APK)" },
  release: { type: "release", format: "aab", label: "Release (AAB for Play Store)" },
};

export interface ReadinessCheck {
  key: string;
  label: string;
  ok: boolean;
  /** Optional checks warn but never stop a build. */
  optional?: boolean;
  message: string;
}

/** What a build needs, as a checklist for the "Generate Build" window. */
export async function buildReadiness(kind: BuildKind, settings?: MobileSettings): Promise<ReadinessCheck[]> {
  const config = settings ?? (await getMobileSettings());
  const tools = findToolchain();
  const release = BUILD_KINDS[kind].type === "release";
  const iconOk = !!config.icon && Boolean(await resolveUploadFile(config.icon.path));
  const splashOk = !!config.splash && Boolean(await resolveUploadFile(config.splash.path));
  // An uploaded google-services.json must list this package, or Gradle stops the build.
  let firebaseMatch = true;
  if (config.firebase_android) {
    try {
      firebaseMatch = firebasePackages(JSON.parse(decryptSecret(config.firebase_android))).includes(config.package_name);
    } catch {
      firebaseMatch = false;
    }
  }
  return [
    { key: "app_name", label: "App name", ok: !!config.app_name.trim(), message: config.app_name.trim() ? config.app_name : "Set the app name in App Settings." },
    { key: "package_name", label: "Package name", ok: PACKAGE_PATTERN.test(config.package_name), message: PACKAGE_PATTERN.test(config.package_name) ? config.package_name : "Set a package name like com.yourstore.app in App Settings." },
    { key: "icon", label: "App icon", ok: iconOk, message: iconOk ? "Ready" : "Choose the app icon in App Settings." },
    { key: "splash", label: "Splash screen", ok: splashOk, message: splashOk ? "Ready" : "Choose the splash image in App Settings." },
    { key: "api_key", label: "API access", ok: true, message: config.api_key ? "The app's API key is ready." : "An API key named \"Mobile App\" will be made for the app." },
    { key: "flutter", label: "Flutter SDK on the server", ok: !!tools.flutter, message: tools.flutter ?? "Flutter was not found. Install it or set FLUTTER_BIN." },
    { key: "android", label: "Android SDK on the server", ok: !!tools.androidHome, message: tools.androidHome ?? "The Android SDK was not found. Install it or set ANDROID_HOME." },
    ...(config.firebase_android && !firebaseMatch ? [{ key: "firebase_package", label: "Firebase file matches the package", ok: false, message: `The uploaded google-services.json does not list ${config.package_name}. Upload the file made for this package, or remove it.` }] : []),
    { key: "java", label: "Java on the server", ok: !!tools.javaHome, message: tools.javaHome ?? "Java 17+ was not found. Install it or set JAVA_HOME." },
    ...(release
      ? [
          { key: "keystore", label: "Signing key", ok: !!tools.keytool, message: config.keystore ? `Made on ${config.keystore.created_at.slice(0, 10)}; every release is signed with it.` : tools.keytool ? "A signing key will be made for this website on the first release." : "keytool (part of Java) was not found." },
          { key: "firebase", label: "Firebase (google-services.json)", ok: !!config.firebase_android, optional: true, message: config.firebase_android ? "Uploaded" : "Optional: upload it in App Settings to use Firebase." },
        ]
      : []),
  ];
}

export const isBuilding = () => !!globalThis.__mobileBuild;

/** Starts the oldest waiting build when nothing is building. Safe to call often. */
export async function runNextBuild(): Promise<string | null> {
  if (globalThis.__mobileBuild) return null;
  await connectDb();
  // A build whose heartbeat stopped died with its server process and can never finish.
  const stale = new Date(Date.now() - 2 * 60_000);
  await MobileAppBuild.updateMany(
    { status: "processing", $or: [{ heartbeat_at: null }, { heartbeat_at: { $lt: stale } }] },
    { $set: { status: "failed", error: "The server restarted during the build.", finished_at: new Date() } },
  ).setOptions({ skipWebsiteScope: true });
  if (await MobileAppBuild.exists({ status: "processing" }).setOptions({ skipWebsiteScope: true })) return null;
  const build = await MobileAppBuild.findOneAndUpdate(
    { status: "pending" },
    { $set: { status: "processing", started_at: new Date(), heartbeat_at: new Date(), log: "" } },
    { sort: { created_at: 1 }, returnDocument: "after" },
  ).setOptions({ skipWebsiteScope: true });
  if (!build) return null;
  const siteId = String((build as unknown as { website_id?: unknown }).website_id ?? "");
  const siteCtx = siteId ? await resolveWebsiteById(siteId) : await resolveWebsiteContext();
  if (!siteCtx) {
    await MobileAppBuild.updateOne({ _id: build._id }, { $set: { status: "failed", error: "Website missing.", finished_at: new Date() } }).setOptions({ skipWebsiteScope: true });
    return null;
  }
  globalThis.__mobileBuild = { id: String(build._id), child: null, cancelled: false };
  void runWithWebsite(siteCtx, () => runBuild(String(build._id)))
    .catch((error) => logger.error("Mobile build crashed", error))
    .finally(() => {
      globalThis.__mobileBuild = undefined;
      void runNextBuild().catch(() => {});
    });
  return String(build._id);
}

/** Stops a waiting or running build. */
export async function cancelBuild(id: string): Promise<boolean> {
  await connectDb();
  const waiting = await MobileAppBuild.updateOne({ _id: id, status: "pending" }, { $set: { status: "cancelled", finished_at: new Date(), error: "Cancelled" } });
  if (waiting.modifiedCount) return true;
  // The build may be running in another server process: it checks this flag every few seconds.
  const running = await MobileAppBuild.updateOne({ _id: id, status: "processing" }, { $set: { cancel_requested: true } });
  if (globalThis.__mobileBuild?.id === id) stopRunning();
  return running.modifiedCount > 0;
}

function stopRunning() {
  const current = globalThis.__mobileBuild;
  if (!current) return;
  current.cancelled = true;
  if (current.child?.pid) {
    try {
      process.kill(-current.child.pid, "SIGTERM");
    } catch {
      current.child.kill("SIGTERM");
    }
  }
}

/** The file of a finished build, for downloading. */
export const artifactPath = (file: string) => dataDir("builds", path.basename(file));
export const resolveArtifactPath = async (file: string) => resolveMobileDataDir("builds", path.basename(file));

export class BuildFailure extends Error {}

async function runBuild(id: string) {
  let log = "";
  let flushed = 0;
  const append = (text: string) => {
    log = (log + text).slice(-LOG_LIMIT);
  };
  const flush = async () => {
    const changed = flushed !== log.length;
    flushed = log.length;
    const doc = await MobileAppBuild.findOneAndUpdate({ _id: id }, { $set: { heartbeat_at: new Date(), ...(changed ? { log } : {}) } }, { projection: { cancel_requested: 1 } }).lean();
    if (doc?.cancel_requested && globalThis.__mobileBuild?.id === id && !globalThis.__mobileBuild.cancelled) stopRunning();
  };
  const timer = setInterval(() => void flush().catch(() => {}), 2000);
  const step = (text: string) => append(`\n▸ ${text}\n`);
  try {
    const build = await MobileAppBuild.findById(id).lean();
    if (!build) return;
    const kind = BUILD_KINDS[(build.type === "debug" ? "debug" : build.format === "apk" ? "release-apk" : "release") as BuildKind];
    const settings = await getMobileSettings();
    const blocking = (await buildReadiness(build.type === "debug" ? "debug" : "release", settings)).filter((check) => !check.ok && !check.optional);
    if (blocking.length) throw new BuildFailure(`Not ready: ${blocking.map((check) => check.label).join(", ")}.`);
    const tools = findToolchain();
    const work = dataDir("work");

    step("Preparing the app source");
    await prepareSource(work);
    const apiKey = await ensureApiKey(settings, { id: build.created_by || null, name: build.created_by_name || "Mobile App builder" });
    await writeAppConfig(work, settings, apiKey, build.version_name);
    await writeAndroidConfig(work, settings, tools, build.type === "release");
    step("Making the launcher icons and splash screen");
    await writeIcons(work, settings);
    if (settings.firebase_android) await fs.writeFile(path.join(work, "android/app/google-services.json"), decryptSecret(settings.firebase_android));

    const args = kind.format === "aab" ? ["build", "appbundle", "--release"] : ["build", "apk", build.type === "debug" ? "--debug" : "--release"];
    args.push(`--build-name=${build.version_name}`, `--build-number=${build.version_code}`, "--no-pub");
    step("flutter pub get");
    await run(tools, ["pub", "get"], work, append);
    step(`flutter ${args.join(" ")}`);
    await run(tools, args, work, append);

    const output = kind.format === "aab" ? path.join(work, "build/app/outputs/bundle/release/app-release.aab") : path.join(work, `build/app/outputs/flutter-apk/app-${build.type}.apk`);
    if (!existsSync(output)) throw new BuildFailure("The build finished but the app file was not found.");
    await fs.mkdir(dataDir("builds"), { recursive: true });
    const safeName = (settings.app_name || "app").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "app";
    const file = `${safeName}-${build.version_name}-${build.version_code}-${build.type}-${id.slice(-6)}.${kind.format}`;
    await fs.copyFile(output, artifactPath(file));
    const size = (await fs.stat(artifactPath(file))).size;
    step(`Done: ${file} (${(size / 1048576).toFixed(1)} MB)`);
    await flush();
    await MobileAppBuild.updateOne({ _id: id }, { $set: { status: "completed", artifact: file, size, finished_at: new Date(), log } });
  } catch (error) {
    const cancelled = globalThis.__mobileBuild?.cancelled;
    const message = cancelled ? "Cancelled" : error instanceof BuildFailure ? error.message : (error as Error).message || "The build failed.";
    append(`\n✗ ${message}\n`);
    if (!(error instanceof BuildFailure) && !cancelled) logger.error("Mobile build failed", error);
    await MobileAppBuild.updateOne({ _id: id }, { $set: { status: cancelled ? "cancelled" : "failed", error: message.slice(0, 500), finished_at: new Date(), log } });
  } finally {
    clearInterval(timer);
  }
}

/** Runs one Flutter command, streaming its output into the log. */
export function run(tools: Toolchain, args: string[], cwd: string, append: (text: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!tools.flutter) return reject(new BuildFailure("Flutter was not found."));
    if (globalThis.__mobileBuild?.cancelled) return reject(new BuildFailure("Cancelled"));
    const child = spawn(tools.flutter, args, { cwd, env: buildEnv(tools), detached: true, stdio: ["ignore", "pipe", "pipe"] });
    if (globalThis.__mobileBuild) globalThis.__mobileBuild.child = child;
    const timeout = setTimeout(() => {
      append("\nThe build took too long and was stopped.\n");
      try {
        process.kill(-child.pid!, "SIGTERM");
      } catch {
        child.kill("SIGTERM");
      }
    }, BUILD_TIMEOUT_MS);
    child.stdout.on("data", (chunk: Buffer) => append(chunk.toString()));
    child.stderr.on("data", (chunk: Buffer) => append(chunk.toString()));
    child.on("error", (error) => {
      clearTimeout(timeout);
      reject(new BuildFailure(`Could not start Flutter: ${error.message}`));
    });
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (globalThis.__mobileBuild) globalThis.__mobileBuild.child = null;
      if (code === 0) resolve();
      else reject(new BuildFailure(`flutter ${args.slice(0, 2).join(" ")} failed (exit code ${code}). See the log.`));
    });
  });
}

/** Copies the app source into the work folder. The compiled caches there are kept, so later builds are faster. */
export async function prepareSource(work: string) {
  const template = templateDir();
  if (!existsSync(path.join(template, "pubspec.yaml"))) throw new BuildFailure("The app source (mobile-app folder) is missing.");
  await fs.mkdir(work, { recursive: true });
  const skip = new Set(["build", ".dart_tool", ".idea", ".gradle", "local.properties", "app.properties", "google-services.json", "key.properties"]);
  for (const entry of await fs.readdir(template)) {
    if (skip.has(entry) || entry.endsWith(".iml")) continue;
    await fs.rm(path.join(work, entry), { recursive: true, force: true });
    await fs.cp(path.join(template, entry), path.join(work, entry), { recursive: true, filter: (source) => !skip.has(path.basename(source)) && !source.endsWith(".iml") });
  }
}

/** The API key built into the app. Made once; made again if an admin deleted it. */
export async function ensureApiKey(settings: MobileSettings, actor: { id: string | null; name: string }): Promise<string> {
  if (settings.api_key && settings.api_key_id && (await ApiKey.exists({ _id: settings.api_key_id }))) return decryptSecret(settings.api_key);
  const created = await createApiKey({ name: "Mobile App", expiresAt: null, actor: { id: actor.id as string, name: actor.name } });
  await saveMobileSettings({ api_key: encryptSecret(created.key), api_key_id: created.id });
  return created.key;
}

/** What the app reads at start: where the API is, its key, name and colours. */
export function appConfig(settings: MobileSettings, apiKey: string, version: string, apiBase?: string) {
  const ctx = getWebsiteContext();
  const base = (apiBase || ctx?.url || getEnv().APP_URL).replace(/\/+$/, "");
  return { api_base: base, api_key: apiKey, app_name: settings.app_name, version, colors: settings.colors };
}

async function writeAppConfig(work: string, settings: MobileSettings, apiKey: string, version: string) {
  await fs.mkdir(path.join(work, "assets"), { recursive: true });
  const base = await getWebsiteBaseUrl();
  await fs.writeFile(path.join(work, "assets/app_config.json"), JSON.stringify(appConfig(settings, apiKey, version, base), null, 2));
}

const escapeProp = (value: string) => value.replace(/\\/g, "\\\\").replace(/\n/g, " ").replace(/[=:]/g, (char) => `\\${char}`);

async function writeAndroidConfig(work: string, settings: MobileSettings, tools: Toolchain, release: boolean) {
  const lines = [`applicationId=${settings.package_name}`, `appLabel=${escapeProp(settings.app_name)}`];
  if (release) {
    const keystore = await ensureKeystore(settings, tools);
    const password = decryptSecret(keystore.store_password);
    lines.push(`storeFile=${escapeProp(dataDir(keystore.file))}`, `storePassword=${escapeProp(password)}`, `keyAlias=${keystore.alias}`, `keyPassword=${escapeProp(password)}`);
  }
  await fs.writeFile(path.join(work, "android/app.properties"), `${lines.join("\n")}\n`);
  const local = [tools.flutter ? `flutter.sdk=${escapeProp(path.dirname(path.dirname(tools.flutter)))}` : "", tools.androidHome ? `sdk.dir=${escapeProp(tools.androidHome)}` : ""].filter(Boolean);
  await fs.writeFile(path.join(work, "android/local.properties"), `${local.join("\n")}\n`);
}

/** The website's release signing key (PKCS12). Made on the first release and kept: Play Store updates need the same key. */
export async function ensureKeystore(settings: MobileSettings, tools: Toolchain) {
  if (settings.keystore && existsSync(dataDir(settings.keystore.file))) return settings.keystore;
  if (!tools.keytool) throw new BuildFailure("keytool was not found, so the signing key cannot be made.");
  await fs.mkdir(dataDir(), { recursive: true });
  const file = "release-key.p12";
  const password = randomToken(18);
  const alias = "release";
  const name = (settings.app_name || "App").replace(/[,=+<>#;"\\]/g, " ");
  await fs.rm(dataDir(file), { force: true });
  await new Promise<void>((resolve, reject) => {
    const child = spawn(tools.keytool!, ["-genkeypair", "-keystore", dataDir(file), "-storetype", "PKCS12", "-alias", alias, "-keyalg", "RSA", "-keysize", "2048", "-validity", "10000", "-storepass", password, "-keypass", password, "-dname", `CN=${name}, O=${name}`], { stdio: "ignore" });
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new BuildFailure("The signing key could not be made."))));
  });
  const keystore = { file, alias, store_password: encryptSecret(password), created_at: new Date().toISOString() };
  await saveMobileSettings({ keystore });
  return keystore;
}

const ICON_SIZES: Record<string, number> = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };

async function writeIcons(work: string, settings: MobileSettings) {
  const res = path.join(work, "android/app/src/main/res");
  const icon = (await resolveUploadFile(settings.icon!.path)) ?? path.join(uploadRoot(), settings.icon!.path);
  for (const [density, size] of Object.entries(ICON_SIZES)) {
    await fs.mkdir(path.join(res, `mipmap-${density}`), { recursive: true });
    await sharp(icon).resize(size, size, { fit: "contain", background: { r: 255, g: 255, b: 255, alpha: 0 } }).png().toFile(path.join(res, `mipmap-${density}/ic_launcher.png`));
  }
  await fs.mkdir(path.join(res, "drawable-nodpi"), { recursive: true });
  const splash = (await resolveUploadFile(settings.splash!.path)) ?? path.join(uploadRoot(), settings.splash!.path);
  await sharp(splash).resize(480, 480, { fit: "inside", withoutEnlargement: true }).png().toFile(path.join(res, "drawable-nodpi/splash.png"));
  const background = /^#[0-9a-f]{6}$/i.test(settings.splash_background) ? settings.splash_background : "#FFFFFF";
  const launch = `<?xml version="1.0" encoding="utf-8"?>\n<layer-list xmlns:android="http://schemas.android.com/apk/res/android">\n    <item><color android:color="${background}" /></item>\n    <item><bitmap android:gravity="center" android:src="@drawable/splash" /></item>\n</layer-list>\n`;
  for (const folder of ["drawable", "drawable-v21"]) {
    await fs.mkdir(path.join(res, folder), { recursive: true });
    await fs.writeFile(path.join(res, folder, "launch_background.xml"), launch);
  }
  // Android 12+ shows its own splash: the icon on the splash colour.
  const styles = 
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <style name="LaunchTheme" parent="@android:style/Theme.Light.NoTitleBar">\n        <item name="android:windowSplashScreenBackground">${background}</item>\n        <item name="android:windowBackground">@drawable/launch_background</item>\n    </style>\n    <style name="NormalTheme" parent="@android:style/Theme.Light.NoTitleBar">\n        <item name="android:windowBackground">?android:colorBackground</item>\n    </style>\n</resources>\n`;
  for (const folder of ["values-v31", "values-night-v31"]) {
    await fs.mkdir(path.join(res, folder), { recursive: true });
    await fs.writeFile(path.join(res, folder, "styles.xml"), styles);
  }
}
