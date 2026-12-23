import { getCurrentAdmin } from "@/lib/auth/current";
import { bellFor } from "@/lib/notifications/inbox";

export const dynamic = "force-dynamic";

const CHECK_MS = 4000;
const LIFETIME_MS = 5 * 60 * 1000;

/**
 * The header bell's live feed (Server-Sent Events): the unread count and newest entries,
 * sent whenever they change. The browser reconnects by itself after the stream ends.
 */
export async function GET(request: Request) {
  const admin = await getCurrentAdmin();
  if (!admin) return new Response("Not signed in", { status: 401 });
  const encoder = new TextEncoder();
  let last = "";
  const stream = new ReadableStream({
    async start(controller) {
      const started = Date.now();
      const send = (text: string) => controller.enqueue(encoder.encode(text));
      send("retry: 5000\n\n");
      while (!request.signal.aborted && Date.now() - started < LIFETIME_MS) {
        try {
          const bell = await bellFor(admin);
          const key = `${bell.unread}:${bell.items[0]?.id ?? ""}:${bell.items.map((item) => (item.read ? 1 : 0)).join("")}`;
          if (key !== last) {
            last = key;
            send(`event: bell\ndata: ${JSON.stringify(bell)}\n\n`);
          } else send(": ping\n\n");
        } catch {
          send(": error\n\n");
        }
        await new Promise((resolve) => setTimeout(resolve, CHECK_MS));
      }
      try {
        controller.close();
      } catch {
        // already closed by the browser
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" } });
}
