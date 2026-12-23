import bcrypt from "bcryptjs";
import mongoose from "mongoose";

const {
  DB_HOST = "127.0.0.1",
  DB_PORT = "27017",
  DB_NAME = "travel",
  DB_USERNAME = "",
  DB_PASSWORD = "",
  DB_AUTH_SOURCE = "admin",
  BCRYPT_ROUNDS = "12",
  SEED_ADMIN_NAME = "Super Admin",
  SEED_ADMIN_EMAIL,
  SEED_ADMIN_PASSWORD,
} = process.env;

if (!SEED_ADMIN_EMAIL || !SEED_ADMIN_PASSWORD) {
  console.error("Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env.local.");
  process.exit(1);
}

function buildUri() {
  let host = (DB_HOST || "").trim();
  if (host.startsWith("mongodb://") || host.startsWith("mongodb+srv://")) {
    return host;
  }
  const isAtlas = host.includes("mongodb.net");
  const isSrv = (isAtlas && !host.includes("-shard-")) || host.startsWith("srv:");
  if (host.startsWith("srv:")) host = host.slice(4);

  const hasAuth = Boolean(DB_USERNAME && DB_PASSWORD);
  const auth = hasAuth ? `${encodeURIComponent(DB_USERNAME)}:${encodeURIComponent(DB_PASSWORD)}@` : "";
  const queryParts = [];
  if (hasAuth && DB_AUTH_SOURCE) queryParts.push(`authSource=${encodeURIComponent(DB_AUTH_SOURCE)}`);
  if (isAtlas && !isSrv) queryParts.push("ssl=true");
  if (isAtlas) {
    queryParts.push("retryWrites=true");
    queryParts.push("w=majority");
  }
  const query = queryParts.length ? `?${queryParts.join("&")}` : "";
  if (isSrv) return `mongodb+srv://${auth}${host}/${encodeURIComponent(DB_NAME)}${query}`;
  return `mongodb://${auth}${host}:${DB_PORT}/${encodeURIComponent(DB_NAME)}${query}`;
}

await mongoose.connect(buildUri());
const col = mongoose.connection.collection("superadmins");
const email = SEED_ADMIN_EMAIL.trim().toLowerCase();
const rounds = Math.min(14, Math.max(8, Number.parseInt(BCRYPT_ROUNDS, 10) || 12));
const now = new Date();
const res = await col.updateOne(
  { email },
  {
    $set: {
      name: SEED_ADMIN_NAME,
      password_hash: await bcrypt.hash(SEED_ADMIN_PASSWORD, rounds),
      status: "active",
      is_primary: true,
      updated_at: now,
    },
    $setOnInsert: { email, created_at: now },
  },
  { upsert: true },
);
await col.createIndex({ email: 1 }, { unique: true });
console.log(res.upsertedCount ? `Created Super Admin ${email}` : `Updated Super Admin ${email}`);
await mongoose.disconnect();
