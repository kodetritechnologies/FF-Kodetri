import "server-only";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { Setting } from "@/models/Setting";
import { NOTIFY_CHANNELS, NOTIFY_EVENTS, type NotifyChannel, type NotifyEvent } from "./events";

/** Settings → Notification Settings: which channels each event is sent on. All on until changed. */
export type ChannelMatrix = Record<NotifyEvent, Record<NotifyChannel, boolean>>;

const KEY = "notification-channels";

export function fullMatrix(): ChannelMatrix {
  return Object.fromEntries(NOTIFY_EVENTS.map((event) => [event.key, Object.fromEntries(NOTIFY_CHANNELS.map((channel) => [channel.key, true]))])) as ChannelMatrix;
}

/** The saved choices merged over "everything on", so new events and channels start switched on. */
export async function getChannelMatrix(): Promise<ChannelMatrix> {
  await connectDb();
  const doc = await Setting.findOne({ key: KEY }).lean().catch(() => null);
  const saved = (doc?.value ?? {}) as Partial<Record<string, Partial<Record<string, boolean>>>>;
  const matrix = fullMatrix();
  for (const event of NOTIFY_EVENTS)
    for (const channel of NOTIFY_CHANNELS) {
      const value = saved[event.key]?.[channel.key];
      if (typeof value === "boolean") matrix[event.key][channel.key] = value;
    }
  return matrix;
}

export async function saveChannelMatrix(input: unknown): Promise<ChannelMatrix> {
  const raw = (input && typeof input === "object" ? input : {}) as Record<string, Record<string, unknown>>;
  const matrix = fullMatrix();
  for (const event of NOTIFY_EVENTS) for (const channel of NOTIFY_CHANNELS) matrix[event.key][channel.key] = raw[event.key]?.[channel.key] === true;
  await saveSetting(KEY, matrix);
  return matrix;
}
