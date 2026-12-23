"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { markNotificationsReadAction } from "@/app/admin/(panel)/notifications/actions";
import { CuiIcon } from "@/components/ui/icon";
import type { BellEntry } from "@/lib/notifications/inbox";

function ago(iso: string, now: number) {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return "Just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** A short two-note chime, made in the browser (no sound file). */
function chime() {
  try {
    const context = new AudioContext();
    [880, 1320].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.08, context.currentTime + index * 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + index * 0.15 + 0.3);
      oscillator.connect(gain).connect(context.destination);
      oscillator.start(context.currentTime + index * 0.15);
      oscillator.stop(context.currentTime + index * 0.15 + 0.3);
    });
  } catch {
    // Sound is a nicety; some browsers block it until the page was clicked.
  }
}

/**
 * The header bell. Updates live (Server-Sent Events): new entries raise the count, show a small
 * pop-up and, when switched on, chime. Clicking an entry marks it read and opens it.
 */
export function NotificationBell({ initial, now: serverNow }: { initial: { unread: number; items: BellEntry[] }; now: number }) {
  const router = useRouter();
  const [bell, setBell] = useState(initial);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(serverNow);
  const [live, setLive] = useState(false);
  const [sound, setSound] = useState(false);
  const [popup, setPopup] = useState<BellEntry | null>(null);
  const newest = useRef(initial.items[0]?.id ?? "");
  // The stream's first message repeats what the page already shows; only later ones are new.
  const firstMessage = useRef(true);
  const box = useRef<HTMLLIElement>(null);

  // The sound choice lives in this browser; read after the first render so server and browser match.
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        setSound(localStorage.getItem("sa_bell_sound") === "on");
      } catch {
        // storage blocked
      }
    });
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    const source = new EventSource("/api/admin/notifications/stream");
    source.onopen = () => setLive(true);
    source.onerror = () => setLive(false);
    source.addEventListener("bell", (event) => {
      const next = JSON.parse((event as MessageEvent).data) as { unread: number; items: BellEntry[] };
      setBell(next);
      setNow(Date.now());
      const top = next.items[0];
      if (top && top.id !== newest.current && !top.read) {
        if (!firstMessage.current) {
          setPopup(top);
          let soundOn = false;
          try {
            soundOn = localStorage.getItem("sa_bell_sound") === "on";
          } catch {
            soundOn = false;
          }
          if (soundOn) chime();
        }
      }
      newest.current = top?.id ?? newest.current;
      firstMessage.current = false;
    });
    return () => source.close();
  }, []);

  useEffect(() => {
    if (!popup) return;
    const timer = setTimeout(() => setPopup(null), 6000);
    return () => clearTimeout(timer);
  }, [popup]);

  useEffect(() => {
    if (!open) return;
    const away = (event: MouseEvent) => !box.current?.contains(event.target as Node) && setOpen(false);
    const key = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  async function openEntry(entry: BellEntry) {
    setOpen(false);
    setPopup(null);
    if (!entry.read) {
      setBell((current) => ({ unread: Math.max(0, current.unread - 1), items: current.items.map((item) => (item.id === entry.id ? { ...item, read: true } : item)) }));
      await markNotificationsReadAction([entry.id]);
    }
    if (entry.link) router.push(entry.link);
  }

  async function readAll() {
    setBell((current) => ({ unread: 0, items: current.items.map((item) => ({ ...item, read: true })) }));
    await markNotificationsReadAction("all");
  }

  function toggleSound() {
    const next = !sound;
    setSound(next);
    try {
      localStorage.setItem("sa_bell_sound", next ? "on" : "off");
    } catch {
      // storage blocked
    }
    if (next) chime();
  }

  return (
    <li className="nav-item dropdown position-relative d-flex align-items-center" ref={box}>
      <button
        type="button"
        className="header-icon-btn"
        aria-label={bell.unread > 0 ? `Notifications, ${bell.unread} unread` : "Notifications"}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <span className="position-relative d-inline-block">
          <CuiIcon name="cil-bell" className="icon icon-lg" />
          {bell.unread > 0 ? (
            <span className="badge bg-danger rounded-pill position-absolute top-0 start-100 translate-middle" style={{ fontSize: "0.65rem" }} data-testid="bell-count">
              {bell.unread > 99 ? "99+" : bell.unread}
            </span>
          ) : null}
        </span>
      </button>
      <div className={`dropdown-menu dropdown-menu-end py-0 ${open ? "show" : ""}`} style={{ position: "absolute", right: 0, top: "100%" }}>
        <div className="dropdown-header bg-body-tertiary d-flex align-items-center gap-2">
          <span className="fw-semibold">Notifications</span>
          <span className={`bell-live ${live ? "is-on" : ""}`} title={live ? "Live" : "Reconnecting…"} />
          <button type="button" className="btn btn-link btn-sm p-0 ms-auto" title={sound ? "Sound on" : "Sound off"} aria-label={sound ? "Turn sound off" : "Turn sound on"} onClick={toggleSound}>
            <i className={`bi bi-${sound ? "volume-up" : "volume-mute"}`} aria-hidden="true" />
          </button>
          {bell.unread > 0 ? (
            <button type="button" className="btn btn-link btn-sm p-0" onClick={() => void readAll()}>
              Mark all as read
            </button>
          ) : null}
        </div>
        <div style={{ width: 340, maxHeight: 420, overflowY: "auto" }}>
          {bell.items.length === 0 ? (
            <div className="dropdown-item-text text-center text-body-secondary py-3">No notifications</div>
          ) : (
            bell.items.map((item) => (
              <button key={item.id} type="button" className={`dropdown-item d-flex align-items-start gap-2 py-2 border-bottom text-wrap ${item.read ? "" : "bell-unread"}`} onClick={() => void openEntry(item)}>
                <span className="avatar-initials flex-shrink-0" style={{ width: 32, height: 32 }}>
                  <i className={`bi bi-${item.icon}`} aria-hidden="true" />
                </span>
                <span style={{ minWidth: 0 }}>
                  <span className="d-block fw-semibold">{item.title}</span>
                  <span className="d-block text-body-secondary small text-truncate" style={{ maxWidth: 250 }}>
                    {item.text}
                  </span>
                  <span className="d-block text-body-secondary small">{ago(item.at, now)}</span>
                </span>
                {!item.read ? <span className="bell-dot ms-auto" aria-label="Unread" /> : null}
              </button>
            ))
          )}
        </div>
        <Link className="dropdown-item text-center small py-2" href="/admin/notifications" onClick={() => setOpen(false)}>
          View all notifications
        </Link>
      </div>
      {popup ? (
        <div className="bell-popup shadow" role="status">
          <button type="button" className="btn-close btn-sm float-end" aria-label="Close" onClick={() => setPopup(null)} />
          <button type="button" className="btn btn-link p-0 text-start text-body text-decoration-none" onClick={() => void openEntry(popup)}>
            <div className="fw-semibold">
              <i className={`bi bi-${popup.icon} me-1`} aria-hidden="true" />
              {popup.title}
            </div>
            <div className="small text-body-secondary">{popup.text}</div>
          </button>
        </div>
      ) : null}
    </li>
  );
}
