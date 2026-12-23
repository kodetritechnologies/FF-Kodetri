import "server-only";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { Setting } from "@/models/Setting";
import { COLOR_KEYS, DEFAULT_COLORS, type ThemeColors } from "./widgets";

export const MOBILE_SETTING_KEY = "mobile-app";

export interface PickedImage {
  id: string;
  path: string;
}

/** The app's identity, look and signing, from App Settings. Secrets are stored encrypted. */
export interface MobileSettings {
  app_name: string;
  package_name: string;
  icon: PickedImage | null;
  splash: PickedImage | null;
  splash_background: string;
  colors: ThemeColors;
  /** Shown to users as the app version, e.g. "1.0.3". */
  version_name: string;
  /** The next Android version code; it goes up by one with every build. */
  next_version_code: number;
  /** Encrypted contents of google-services.json and GoogleService-Info.plist. */
  firebase_android: string;
  firebase_ios: string;
  /** The API key built into the app (encrypted), and its id, made the first time a build needs it. */
  api_key: string;
  api_key_id: string;
  /** Release signing key, made once per website and kept for every later release. */
  keystore: { file: string; alias: string; store_password: string; created_at: string } | null;
  /** The mobile theme in use. */
  active_theme: string;
}

export const DEFAULT_MOBILE_SETTINGS: MobileSettings = {
  app_name: "",
  package_name: "",
  icon: null,
  splash: null,
  splash_background: "#FFFFFF",
  colors: DEFAULT_COLORS,
  version_name: "1.0.0",
  next_version_code: 1,
  firebase_android: "",
  firebase_ios: "",
  api_key: "",
  api_key_id: "",
  keystore: null,
  active_theme: "classic",
};

/** com.example.store: two or more parts, each a letter then letters, digits or _. */
export const PACKAGE_PATTERN = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/;

export async function getMobileSettings(): Promise<MobileSettings> {
  await connectDb();
  const stored = ((await Setting.findOne({ key: MOBILE_SETTING_KEY }).lean())?.value ?? {}) as Partial<MobileSettings>;
  const colors = { light: { ...DEFAULT_COLORS.light, ...(stored.colors?.light ?? {}) }, dark: { ...DEFAULT_COLORS.dark, ...(stored.colors?.dark ?? {}) } };
  for (const mode of ["light", "dark"] as const) for (const key of COLOR_KEYS) if (!/^#[0-9a-f]{6}$/i.test(colors[mode][key])) colors[mode][key] = DEFAULT_COLORS[mode][key];
  return { ...DEFAULT_MOBILE_SETTINGS, ...stored, colors };
}

export async function saveMobileSettings(patch: Partial<MobileSettings>): Promise<MobileSettings> {
  const next = { ...(await getMobileSettings()), ...patch };
  await saveSetting(MOBILE_SETTING_KEY, next);
  return next;
}

/** Takes the next version code for a build and moves the counter on, in one step. */
export async function takeVersionCode(): Promise<number> {
  await connectDb();
  const stored = (await Setting.findOne({ key: MOBILE_SETTING_KEY }).lean())?.value as Partial<MobileSettings> | undefined;
  if (typeof stored?.next_version_code !== "number") await saveMobileSettings({});
  const doc = await Setting.findOneAndUpdate({ key: MOBILE_SETTING_KEY }, { $inc: { "value.next_version_code": 1 } }, { returnDocument: "before" }).lean();
  return Number((doc?.value as Partial<MobileSettings> | undefined)?.next_version_code ?? 1);
}

type Raw = Record<string, unknown>;
const obj = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});

/** Why a google-services.json would break the Android build, or "" when it looks right. */
export function firebaseProblem(parsed: unknown): string {
  const root = obj(parsed);
  const info = obj(root.project_info);
  if (!info.project_number || !info.project_id) return "This is not a complete google-services.json file (project_info is missing).";
  const clients = Array.isArray(root.client) ? root.client.map(obj) : [];
  if (!clients.length) return "This google-services.json file lists no Android app.";
  for (const client of clients) {
    const app = obj(client.client_info);
    if (!app.mobilesdk_app_id || !obj(app.android_client_info).package_name) return "An Android app in this google-services.json has no app id or package name.";
    if (!Array.isArray(client.api_key) || !client.api_key.length) return "An Android app in this google-services.json has no API key.";
  }
  return "";
}

/** Package names a google-services.json is made for. */
export function firebasePackages(parsed: unknown): string[] {
  const clients = Array.isArray(obj(parsed).client) ? (obj(parsed).client as unknown[]).map(obj) : [];
  return clients.map((client) => String(obj(obj(client.client_info).android_client_info).package_name ?? "")).filter(Boolean);
}
