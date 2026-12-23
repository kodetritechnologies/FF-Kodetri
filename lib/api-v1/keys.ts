import "server-only";
import { createHash, randomBytes } from "crypto";
import { cacheDelete, cacheRemember } from "@/lib/cache";
import { connectDb } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { ApiKey } from "@/models/ApiKey";

/** 24 random bytes as hex: 48 characters, the same length the reference used. */
const KEY_BYTES = 24;
const KEY_PATTERN = /^[0-9a-f]{48}$/;

const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");
const cacheKey = (hash: string) => `apikey:${hash}`;

export const visibleKey = (key: string) => `${key.slice(0, 4)}••••••••${key.slice(-4)}`;

/** Makes a new key. The plain key is returned once and never stored. */
export async function createApiKey(input: { name: string; expiresAt: Date | null; actor: { id: string; name: string } }) {
  const key = randomBytes(KEY_BYTES).toString("hex");
  await connectDb();
  const doc = await new ApiKey({
    name: input.name,
    key_hash: hashKey(key),
    visible_key: visibleKey(key),
    expires_at: input.expiresAt,
    created_by: input.actor.id,
    created_by_name: input.actor.name,
  }).save();
  return { id: String(doc._id), key, visible: doc.visible_key };
}

/** Deletes a key; requests with it stop working at once. */
export async function deleteApiKey(id: string): Promise<{ name: string } | null> {
  await connectDb();
  const doc = await ApiKey.findByIdAndDelete(id).lean();
  if (!doc) return null;
  await cacheDelete(cacheKey(doc.key_hash));
  return { name: doc.name };
}

/** The key a request carries: "x-api-key", the reference's "access_key", or "Authorization: Bearer". */
export function sentKey(request: Request): string {
  const headers = request.headers;
  const bearer = headers.get("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
  return (headers.get("x-api-key") ?? headers.get("access_key") ?? bearer ?? "").trim().toLowerCase();
}

// Uses are counted in memory and written at most once a minute per key.
const pending = new Map<string, { count: number; flushAt: number }>();

function countUse(id: string) {
  const now = Date.now();
  const entry = pending.get(id) ?? { count: 0, flushAt: now };
  entry.count++;
  pending.set(id, entry);
  if (now < entry.flushAt) return;
  const count = entry.count;
  pending.set(id, { count: 0, flushAt: now + 60_000 });
  void ApiKey.updateOne({ _id: id }, { $set: { last_used_at: new Date() }, $inc: { uses: count } }).catch(() => {});
}

/** Checks the request's key and returns which key it is, or throws a 401. */
export async function verifyApiKey(request: Request): Promise<{ id: string; name: string }> {
  const key = sentKey(request);
  const invalid = new AppError("Invalid or missing API key. Send it in the x-api-key header.", 401, "unauthorized");
  if (!KEY_PATTERN.test(key)) throw invalid;
  const hash = hashKey(key);
  const found = await cacheRemember(cacheKey(hash), 60, async () => {
    await connectDb();
    const doc = await ApiKey.findOne({ key_hash: hash }).select("name expires_at").lean();
    return doc ? { id: String(doc._id), name: doc.name, expires: doc.expires_at ? doc.expires_at.getTime() : null } : null;
  });
  if (!found) throw invalid;
  if (found.expires !== null && found.expires <= Date.now()) throw new AppError("This API key has expired.", 401, "key_expired");
  countUse(found.id);
  return { id: found.id, name: found.name };
}
