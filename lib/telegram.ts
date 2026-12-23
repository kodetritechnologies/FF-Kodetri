import "server-only";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { decryptSecret, encryptSecret } from "@/lib/security/crypto";
import { saveSetting } from "@/lib/settings";
import { Setting } from "@/models/Setting";

const KEY = "telegram";

interface StoredTelegram {
  tokenEncrypted: string;
  botUsername: string;
  chatId: string;
}

export interface TelegramView {
  hasToken: boolean;
  botUsername: string;
  chatId: string;
}

const TOKEN = /^\d{5,20}:[\w-]{20,80}$/;
export const isTelegramToken = (value: string) => TOKEN.test(value);
export const isTelegramChatId = (value: string) => /^-?\d{1,20}$/.test(value);

async function read(): Promise<StoredTelegram> {
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean();
  const value = (doc?.value ?? {}) as Partial<StoredTelegram>;
  return {
    tokenEncrypted: String(value.tokenEncrypted ?? ""),
    botUsername: String(value.botUsername ?? ""),
    chatId: String(value.chatId ?? ""),
  };
}

async function write(value: StoredTelegram): Promise<void> {
  await saveSetting(KEY, value);
}

export async function telegramView(): Promise<TelegramView> {
  const stored = await read();
  return {
    hasToken: Boolean(stored.tokenEncrypted),
    botUsername: stored.botUsername,
    chatId: stored.chatId,
  };
}

async function token(): Promise<string | null> {
  const stored = await read();
  if (!stored.tokenEncrypted) return null;
  try {
    return decryptSecret(stored.tokenEncrypted);
  } catch {
    return null;
  }
}

type TelegramAnswer<T> = { ok: boolean; result?: T; description?: string; error_code?: number };

async function call<T>(
  botToken: string,
  method: string,
  body?: Record<string, unknown>,
): Promise<TelegramAnswer<T>> {
  const response = await fetch(`${getEnv().TELEGRAM_API_URL.replace(/\/+$/, "")}/bot${botToken}/${method}`, {
    method: body ? "POST" : "GET",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000),
  });
  return (await response
    .json()
    .catch(() => ({
      ok: false,
      description: `Telegram answered ${response.status}`,
    }))) as TelegramAnswer<T>;
}

/** Checks a token with Telegram and saves it. A new token forgets the old chat. */
export async function connectTelegramToken(
  botToken: string,
): Promise<{ ok: true; botUsername: string } | { ok: false; message: string }> {
  const answer = await call<{ username?: string }>(botToken, "getMe");
  if (!answer.ok || !answer.result)
    return { ok: false, message: "Failed to verify token with Telegram. Please check your token." };
  const current = await read();
  const same = current.tokenEncrypted && (await token()) === botToken;
  await write({
    tokenEncrypted: encryptSecret(botToken),
    botUsername: answer.result.username ?? "",
    chatId: same ? current.chatId : "",
  });
  return { ok: true, botUsername: answer.result.username ?? "" };
}

/** The chat of the newest message sent to the bot, if someone has written to it. */
export async function detectTelegramChat(): Promise<
  { chatId: string; name: string } | { error: string } | null
> {
  const botToken = await token();
  if (!botToken) return { error: "Save the bot token first." };
  const answer = await call<
    Array<{
      message?: { chat?: { id: number; first_name?: string; title?: string; username?: string } };
    }>
  >(botToken, "getUpdates", { limit: 20, allowed_updates: ["message"] });
  if (!answer.ok) {
    if (answer.error_code === 409)
      return {
        error:
          "This bot is connected to a webhook, so messages cannot be read here. Enter the Chat ID manually.",
      };
    return { error: answer.description || "Telegram could not be reached." };
  }
  const chats = (answer.result ?? [])
    .map((update) => update.message?.chat)
    .filter((chat): chat is NonNullable<typeof chat> => Boolean(chat));
  const latest = chats[chats.length - 1];
  if (!latest) return null;
  return {
    chatId: String(latest.id),
    name: latest.title || latest.first_name || latest.username || "",
  };
}

export async function saveTelegramChat(chatId: string): Promise<void> {
  const current = await read();
  await write({ ...current, chatId });
}

export async function disconnectTelegram(): Promise<void> {
  await write({ tokenEncrypted: "", botUsername: "", chatId: "" });
}

export async function telegramReady(): Promise<boolean> {
  const stored = await read();
  return Boolean(stored.tokenEncrypted && stored.chatId);
}

/** Sends a message to the connected chat. Throws when Telegram refuses it. */
export async function sendTelegram(text: string): Promise<void> {
  const stored = await read();
  const botToken = await token();
  if (!botToken || !stored.chatId) throw new Error("Telegram is not connected.");
  const answer = await call(botToken, "sendMessage", {
    chat_id: stored.chatId,
    text: text.slice(0, 4000),
    disable_web_page_preview: true,
  });
  if (!answer.ok) throw new Error(answer.description || "Telegram refused the message.");
}
