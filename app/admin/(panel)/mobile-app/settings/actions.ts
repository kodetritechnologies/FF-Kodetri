"use server";

import { revalidatePath } from "next/cache";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { firebasePackages, firebaseProblem, getMobileSettings, PACKAGE_PATTERN, saveMobileSettings } from "@/lib/mobile-app/settings";
import { cleanColors } from "@/lib/mobile-app/widgets";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { plainText } from "@/lib/security/sanitize";
import { File as FileModel } from "@/models/File";

type Result = { ok: boolean; message: string };

async function done(actor: { id: string; name: string }, summary: string): Promise<Result> {
  await logActivity({ module: "MobileApp", action: "updated", actorId: actor.id, actorName: actor.name, summary });
  revalidatePath("/admin/mobile-app/settings");
  return { ok: true, message: "Saved successfully!" };
}

/** Theme Colors card: the app-wide light and dark colours (the screen editor edits the same ones). */
export async function saveAppColorsAction(input: unknown): Promise<Result> {
  const actor = await authorize("MobileApp", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change the app settings." };
  const current = await getMobileSettings();
  await saveMobileSettings({ colors: cleanColors(input, current.colors) });
  return done(actor, "Mobile app colours updated");
}

async function image(id: unknown) {
  if (typeof id !== "string" || !/^[0-9a-f]{24}$/.test(id)) return null;
  const file = await FileModel.findById(id).select("path mime").lean();
  return file && String(file.mime).startsWith("image/") ? { id, path: file.path } : null;
}

/** App Details card: name, package, version, icon and splash. */
export async function saveAppDetailsAction(input: { app_name?: string; package_name?: string; version_name?: string; icon?: string; splash?: string; splash_background?: string }): Promise<Result & { errors?: Record<string, string> }> {
  const actor = await authorize("MobileApp", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change the app settings." };
  await connectDb();
  const errors: Record<string, string> = {};
  const appName = plainText(String(input?.app_name ?? "")).trim().slice(0, 30);
  const packageName = String(input?.package_name ?? "").trim().toLowerCase();
  const version = String(input?.version_name ?? "").trim();
  const background = String(input?.splash_background ?? "").trim().toUpperCase();
  if (!appName) errors.app_name = "Please enter the app name.";
  if (!PACKAGE_PATTERN.test(packageName) || packageName.length > 150) errors.package_name = "Use a name like com.yourstore.app: lower-case letters, digits and _, in two or more parts.";
  if (!/^\d{1,4}(\.\d{1,4}){0,3}$/.test(version)) errors.version_name = "Use numbers like 1.0.0.";
  if (background && !/^#[0-9A-F]{6}$/.test(background)) errors.splash_background = "Use a colour like #FFFFFF.";
  const [icon, splash] = await Promise.all([input?.icon ? image(input.icon) : null, input?.splash ? image(input.splash) : null]);
  if (input?.icon && !icon) errors.icon = "Choose an image file.";
  if (input?.splash && !splash) errors.splash = "Choose an image file.";
  if (Object.keys(errors).length) return { ok: false, message: "Please fix the marked fields.", errors };
  await saveMobileSettings({ app_name: appName, package_name: packageName, version_name: version, icon, splash, splash_background: background || "#FFFFFF" });
  return done(actor, `Mobile app details updated (${appName}, ${packageName})`);
}

/** Firebase config files, sent as text by the browser. They are kept encrypted. */
export async function saveFirebaseAction(platform: "android" | "ios", content: string): Promise<Result> {
  const actor = await authorize("MobileApp", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change the app settings." };
  const text = String(content ?? "");
  if (text.length > 200_000) return { ok: false, message: "That file is too large." };
  let warning = "";
  if (platform === "android") {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return { ok: false, message: "Invalid JSON file for Android Firebase configuration." };
    }
    const problem = firebaseProblem(parsed);
    if (problem) return { ok: false, message: problem };
    const settings = await getMobileSettings();
    const packages = firebasePackages(parsed);
    if (settings.package_name && !packages.includes(settings.package_name)) warning = ` Note: it does not list ${settings.package_name}; builds stop until it does.`;
    await saveMobileSettings({ firebase_android: encryptSecret(text) });
  } else {
    if (!/<plist[\s>]/.test(text)) return { ok: false, message: "This is not a GoogleService-Info.plist file." };
    await saveMobileSettings({ firebase_ios: encryptSecret(text) });
  }
  await done(actor, `Firebase config uploaded (${platform})`);
  return { ok: true, message: `Firebase config saved.${warning}` };
}

export async function removeFirebaseAction(platform: "android" | "ios"): Promise<Result> {
  const actor = await authorize("MobileApp", "update");
  if (!actor) return { ok: false, message: "You do not have permission to change the app settings." };
  await saveMobileSettings(platform === "android" ? { firebase_android: "" } : { firebase_ios: "" });
  await done(actor, `Firebase config removed (${platform})`);
  return { ok: true, message: "Firebase config removed." };
}

/** The signing key's alias and password, for uploading the key to Play Console. */
export async function revealKeystoreAction(): Promise<{ ok: boolean; message: string; alias?: string; password?: string }> {
  const actor = await authorize("MobileApp", "update");
  if (!actor) return { ok: false, message: "You do not have permission to see the signing key." };
  const settings = await getMobileSettings();
  if (!settings.keystore) return { ok: false, message: "No signing key yet. It is made with the first release build." };
  await logActivity({ module: "MobileApp", action: "viewed", actorId: actor.id, actorName: actor.name, summary: "Signing key password shown" });
  return { ok: true, message: "", alias: settings.keystore.alias, password: decryptSecret(settings.keystore.store_password) };
}
