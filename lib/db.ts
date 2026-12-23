import mongoose from "mongoose";
import { getEnv } from "@/lib/config/env";
import { createLogger } from "@/lib/logger";

const logger = createLogger("db");

export interface MongoParams {
  host: string;
  port: number;
  name: string;
  username?: string;
  password?: string;
  authSource?: string;
  ssl?: boolean;
}

export function buildMongoUri(params: MongoParams): string {
  const { port, name, username, password, authSource = "admin", ssl } = params;
  let host = (params.host || "").trim();

  // If a full URI was provided
  if (host.startsWith("mongodb://") || host.startsWith("mongodb+srv://")) {
    try {
      const url = new URL(host);
      if (username && password && !url.username) {
        url.username = encodeURIComponent(username);
        url.password = encodeURIComponent(password);
      }
      if (name && (!url.pathname || url.pathname === "/")) {
        url.pathname = `/${encodeURIComponent(name)}`;
      }
      return url.toString();
    } catch {
      return host;
    }
  }

  // Detect MongoDB Atlas or SRV cluster
  const isAtlas = host.includes("mongodb.net");
  const isSrv = (isAtlas && !host.includes("-shard-")) || host.startsWith("srv:");
  if (host.startsWith("srv:")) {
    host = host.slice(4);
  }

  const useSsl = ssl === true || isAtlas || isSrv;
  const hasAuth = Boolean(username && password);
  const auth = hasAuth ? `${encodeURIComponent(username!)}:${encodeURIComponent(password!)}@` : "";

  const queryParts: string[] = [];
  if (hasAuth && authSource) {
    queryParts.push(`authSource=${encodeURIComponent(authSource)}`);
  }
  if (useSsl && !isSrv) {
    queryParts.push("ssl=true");
  }
  if (isAtlas) {
    queryParts.push("retryWrites=true");
    queryParts.push("w=majority");
  }

  const query = queryParts.length > 0 ? `?${queryParts.join("&")}` : "";

  if (isSrv) {
    return `mongodb+srv://${auth}${host}/${encodeURIComponent(name)}${query}`;
  }

  return `mongodb://${auth}${host}:${port}/${encodeURIComponent(name)}${query}`;
}

// Kept on globalThis so dev hot reloads reuse the same connection.
const store = globalThis as typeof globalThis & {
  __dbPromise?: Promise<typeof mongoose> | null;
  __dbEventsBound?: boolean;
};

function safeDbTarget(host: string, port: number): string {
  const trimmed = (host || "").trim();
  if (trimmed.startsWith("mongodb://") || trimmed.startsWith("mongodb+srv://")) {
    try {
      return new URL(trimmed).host || "mongodb";
    } catch {
      return "mongodb";
    }
  }
  const clean = trimmed.startsWith("srv:") ? trimmed.slice(4) : trimmed;
  return `${clean}:${port}`;
}

export async function connectDb(): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return mongoose;
  if (store.__dbPromise) return store.__dbPromise;

  const env = getEnv();
  const target = safeDbTarget(env.DB_HOST, env.DB_PORT);
  const uri = buildMongoUri({
    host: env.DB_HOST,
    port: env.DB_PORT,
    name: env.DB_NAME,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    authSource: env.DB_AUTH_SOURCE,
  });

  if (!store.__dbEventsBound) {
    store.__dbEventsBound = true;
    mongoose.connection.on("disconnected", () => {
      logger.warn(`Disconnected from database "${env.DB_NAME}"`);
    });
    mongoose.connection.on("reconnected", () => {
      logger.info(`Reconnected to database "${env.DB_NAME}"`);
    });
    mongoose.connection.on("error", (err) => {
      logger.error("Database connection error", err);
    });
  }

  const started = Date.now();
  logger.info(`Connecting to database "${env.DB_NAME}" (${target})`);

  store.__dbPromise = mongoose
    .connect(uri, {
      maxPoolSize: 20,
      minPoolSize: 2,
      serverSelectionTimeoutMS: 10_000,
      socketTimeoutMS: 45_000,
    })
    .then((instance) => {
      logger.info(`Connected to database "${env.DB_NAME}" (${Date.now() - started}ms)`, {
        db: env.DB_NAME,
        target,
      });
      return instance;
    })
    .catch((error) => {
      store.__dbPromise = null;
      logger.error("Database connection failed", error);
      throw error;
    });

  return store.__dbPromise;
}

export async function pingDb(): Promise<boolean> {
  try {
    await connectDb();
    const result = await mongoose.connection.db?.admin().ping();
    return result?.ok === 1;
  } catch {
    return false;
  }
}

export async function disconnectDb(): Promise<void> {
  store.__dbPromise = null;
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
