"use client";

import { useRouter } from "next/navigation";
import { confirmDialog, toast } from "@/lib/confirm";
import { markNotificationsReadAction } from "./actions";

export function NotificationRowActions({ id, link, read }: { id: string; link: string; read: boolean }) {
  const router = useRouter();
  return (
    <div className="d-flex gap-1 flex-shrink-0">
      {link ? (
        <button
          type="button"
          className="btn btn-sm btn-outline-primary"
          onClick={async () => {
            if (!read) await markNotificationsReadAction([id]);
            router.push(link);
          }}
        >
          Open
        </button>
      ) : null}
      {!read ? (
        <button
          type="button"
          className="btn btn-sm btn-ghost-primary rounded-circle"
          title="Mark as read"
          aria-label="Mark as read"
          onClick={async () => {
            await markNotificationsReadAction([id]);
            router.refresh();
          }}
        >
          <i className="bi bi-check2" aria-hidden="true" />
        </button>
      ) : (
        <span className="btn btn-sm text-success" title="Read">
          <i className="bi bi-check2-all" aria-hidden="true" />
        </span>
      )}
    </div>
  );
}

export function MarkAllRead() {
  const router = useRouter();
  return (
    <button
      type="button"
      className="btn btn-sm btn-outline-secondary"
      onClick={async () => {
        if (!(await confirmDialog({ title: "Mark all read?", text: "Mark all notifications as read?", confirmText: "Yes, mark all" }))) return;
        const result = await markNotificationsReadAction("all");
        toast(result.ok ? "success" : "error", result.message);
        router.refresh();
      }}
    >
      <i className="bi bi-check2-all me-1" aria-hidden="true" /> Mark All Read
    </button>
  );
}
