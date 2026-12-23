"use server";

import { createHash, randomBytes } from "crypto";
import fs from "fs/promises";
import path from "path";
import { revalidatePath } from "next/cache";
import QRCode from "qrcode";
import sharp from "sharp";
import { logActivity } from "@/lib/activity";
import { getCurrentAdmin } from "@/lib/auth/current";
import { verifyPassword } from "@/lib/auth/password";
import { newTotpSecret, otpauthUrl, verifyTotp } from "@/lib/auth/totp";
import { connectDb } from "@/lib/db";
import { mediaUrl, resolveUploadRoot } from "@/lib/files";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { getSite } from "@/lib/site";
import { Admin } from "@/models/Admin";

type Result = { ok: boolean; message: string };

const BACKUP_COUNT = 10;
const hashBackup = (code: string) => createHash("sha256").update(code.toLowerCase().replace(/[^a-z0-9]/g, "")).digest("hex");

/** Ten single-use backup codes like "k7m2-9qx4"; only their hashes are stored. */
function makeBackupCodes(): { codes: string[]; hashes: string[] } {
  const alphabet = "abcdefghjkmnpqrstuvwxyz23456789";
  const codes = Array.from({ length: BACKUP_COUNT }, () => {
    const bytes = randomBytes(8);
    const raw = [...bytes].map((byte) => alphabet[byte % alphabet.length]).join("");
    return `${raw.slice(0, 4)}-${raw.slice(4)}`;
  });
  return { codes, hashes: codes.map(hashBackup) };
}

/** Step 1 of turning 2FA on: a new secret, shown as a QR code and as text. Not active until confirmed. */
export async function beginTwoFactorAction(): Promise<{ ok: boolean; message: string; qr?: string; secret?: string }> {
  const me = await getCurrentAdmin();
  if (!me) return { ok: false, message: "Please sign in again." };
  await connectDb();
  const admin = await Admin.findById(me.id);
  if (!admin) return { ok: false, message: "Please sign in again." };
  if (admin.two_factor_enabled) return { ok: false, message: "Two-factor authentication is already on." };
  const secret = newTotpSecret();
  admin.set("two_factor_secret", encryptSecret(secret));
  await admin.save();
  const site = await getSite();
  const qr = await QRCode.toDataURL(otpauthUrl(secret, admin.email, site?.name || "Standalone"), { margin: 1, width: 220 });
  return { ok: true, message: "", qr, secret: secret.replace(/(.{4})/g, "$1 ").trim() };
}

/** Step 2: the first code from the app proves it is set up; 2FA turns on and the backup codes are shown once. */
export async function confirmTwoFactorAction(code: string): Promise<{ ok: boolean; message: string; codes?: string[] }> {
  const me = await getCurrentAdmin();
  if (!me) return { ok: false, message: "Please sign in again." };
  await connectDb();
  const admin = await Admin.findById(me.id).select("+two_factor_secret");
  if (!admin?.two_factor_secret) return { ok: false, message: "Start again: click Enable two-factor authentication." };
  if (admin.two_factor_enabled) return { ok: false, message: "Two-factor authentication is already on." };
  if (!verifyTotp(decryptSecret(admin.two_factor_secret), String(code ?? ""))) return { ok: false, message: "Invalid verification code. Check the time on your phone and try the newest code." };
  const { codes, hashes } = makeBackupCodes();
  admin.set({ two_factor_enabled: true, two_factor_enabled_at: new Date(), two_factor_backup_hashes: hashes, two_factor_attempts: 0 });
  await admin.save();
  await logActivity({ module: "Profile", action: "2fa_enabled", actorId: me.id, actorName: me.name, targetId: me.id, summary: "Turned on two-factor authentication" });
  revalidatePath("/admin/profile");
  return { ok: true, message: "Two-factor authentication is on.", codes };
}

/** New backup codes (the old ones stop working). Needs a code from the app. */
export async function regenerateBackupCodesAction(code: string): Promise<{ ok: boolean; message: string; codes?: string[] }> {
  const me = await getCurrentAdmin();
  if (!me) return { ok: false, message: "Please sign in again." };
  await connectDb();
  const admin = await Admin.findById(me.id).select("+two_factor_secret");
  if (!admin?.two_factor_enabled || !admin.two_factor_secret) return { ok: false, message: "Two-factor authentication is not on." };
  if (!verifyTotp(decryptSecret(admin.two_factor_secret), String(code ?? ""))) return { ok: false, message: "Invalid verification code." };
  const { codes, hashes } = makeBackupCodes();
  admin.set("two_factor_backup_hashes", hashes);
  await admin.save();
  await logActivity({ module: "Profile", action: "2fa_backup_codes", actorId: me.id, actorName: me.name, targetId: me.id, summary: "Made new 2FA backup codes" });
  revalidatePath("/admin/profile");
  return { ok: true, message: "New backup codes made. The old ones no longer work.", codes };
}

/** Turns 2FA off. Needs the password and a code from the app (or a backup code). */
export async function disableTwoFactorAction(password: string, code: string): Promise<Result> {
  const me = await getCurrentAdmin();
  if (!me) return { ok: false, message: "Please sign in again." };
  await connectDb();
  const admin = await Admin.findById(me.id).select("+password_hash +two_factor_secret +two_factor_backup_hashes");
  if (!admin?.two_factor_enabled) return { ok: false, message: "Two-factor authentication is not on." };
  if (!(await verifyPassword(String(password ?? ""), admin.password_hash || undefined))) return { ok: false, message: "The password is not correct." };
  const typed = String(code ?? "").trim();
  const codeOk = /^\d{6}$/.test(typed) ? verifyTotp(decryptSecret(admin.two_factor_secret ?? ""), typed) : (admin.two_factor_backup_hashes ?? []).includes(hashBackup(typed));
  if (!codeOk) return { ok: false, message: "Invalid verification code." };
  admin.set({ two_factor_enabled: false, two_factor_secret: "", two_factor_backup_hashes: [], two_factor_enabled_at: null, trusted_devices: [] });
  await admin.save();
  await logActivity({ module: "Profile", action: "2fa_disabled", actorId: me.id, actorName: me.name, targetId: me.id, summary: "Turned off two-factor authentication" });
  revalidatePath("/admin/profile");
  return { ok: true, message: "Two-factor authentication is off." };
}

/** Every remembered browser has to give a 2FA code again. */
export async function forgetDevicesAction(): Promise<Result> {
  const me = await getCurrentAdmin();
  if (!me) return { ok: false, message: "Please sign in again." };
  await connectDb();
  await Admin.updateOne({ _id: me.id }, { $set: { trusted_devices: [] } });
  revalidatePath("/admin/profile");
  return { ok: true, message: "Remembered devices forgotten. They will ask for a code next time." };
}

const AVATAR_DIR = "avatars";

async function removeAvatarFile(url: string) {
  const prefix = mediaUrl(`${AVATAR_DIR}/`);
  if (!url.startsWith(prefix)) return;
  const root = await resolveUploadRoot();
  await fs.rm(path.join(root, AVATAR_DIR, path.basename(url)), { force: true }).catch(() => {});
}

/** Saves a new profile photo: cut to a 256 × 256 square around the most interesting part, as WebP. */
export async function uploadAvatarAction(formData: FormData): Promise<Result & { url?: string }> {
  const me = await getCurrentAdmin();
  if (!me) return { ok: false, message: "Please sign in again." };
  const file = formData.get("photo");
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: "Choose a photo." };
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) return { ok: false, message: "Use a JPG, PNG, WebP or GIF image." };
  if (file.size > 5 * 1024 * 1024) return { ok: false, message: "The photo can be up to 5 MB." };
  let bytes: Buffer;
  try {
    bytes = await sharp(Buffer.from(await file.arrayBuffer()))
      .rotate()
      .resize(256, 256, { fit: "cover", position: sharp.strategy.attention })
      .webp({ quality: 85 })
      .toBuffer();
  } catch {
    return { ok: false, message: "This file is not a valid image." };
  }
  const name = `${me.id}-${randomBytes(4).toString("hex")}.webp`;
  const root = await resolveUploadRoot();
  await fs.mkdir(path.join(root, AVATAR_DIR), { recursive: true });
  await fs.writeFile(path.join(root, AVATAR_DIR, name), bytes);
  await connectDb();
  const admin = await Admin.findById(me.id);
  if (!admin) return { ok: false, message: "Please sign in again." };
  const old = admin.avatar;
  admin.avatar = mediaUrl(`${AVATAR_DIR}/${name}`);
  await admin.save();
  if (old) await removeAvatarFile(old);
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Profile photo updated.", url: admin.avatar };
}

export async function removeAvatarAction(): Promise<Result> {
  const me = await getCurrentAdmin();
  if (!me) return { ok: false, message: "Please sign in again." };
  await connectDb();
  const admin = await Admin.findById(me.id);
  if (!admin) return { ok: false, message: "Please sign in again." };
  if (admin.avatar) await removeAvatarFile(admin.avatar);
  admin.avatar = "";
  await admin.save();
  revalidatePath("/admin", "layout");
  return { ok: true, message: "Profile photo removed." };
}
