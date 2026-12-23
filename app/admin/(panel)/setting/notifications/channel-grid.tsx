"use client";

import Link from "next/link";
import { useState } from "react";
import { toast } from "@/lib/confirm";
import { saveNotificationChannelsAction } from "./actions";

type Matrix = Record<string, Record<string, boolean>>;

/** Event × channel switches: which messages the team gets, and where. */
export function ChannelGrid({
  initial,
  events,
  channels,
  readOnly,
}: {
  initial: Matrix;
  events: Array<{ key: string; label: string }>;
  channels: Array<{ key: string; label: string; ready: boolean }>;
  readOnly: boolean;
}) {
  const [matrix, setMatrix] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (event: string, channel: string, value: boolean) => setMatrix((current) => ({ ...current, [event]: { ...current[event], [channel]: value } }));
  const column = (channel: string, value: boolean) => setMatrix((current) => Object.fromEntries(Object.entries(current).map(([event, row]) => [event, events.some((item) => item.key === event) ? { ...row, [channel]: value } : row])));

  return (
    <div className="card">
      <div className="card-header card-header-dark">Manage Event Notifications</div>
      <div className="card-body">
        <p className="small text-body-secondary">
          Choose where the team is told about each event. Messages go to the admins with full access (their email and profile phone number). The bell in the header always shows them.
        </p>
        <div className="table-responsive">
          <table className="table align-middle" data-testid="channel-grid">
            <thead>
              <tr>
                <th>Event</th>
                {channels.map((channel) => (
                  <th key={channel.key} className="text-center">
                    <div>{channel.label}</div>
                    {channel.ready ? (
                      <span className="badge bg-success-subtle text-success">Set up</span>
                    ) : (
                      <Link href="/admin/setting/credentials" className="badge bg-secondary-subtle text-secondary text-decoration-none" title="Not set up: nothing is sent on this channel">
                        Not set up
                      </Link>
                    )}
                    {!readOnly ? (
                      <div className="small mt-1">
                        <button type="button" className="btn btn-link btn-sm p-0" onClick={() => column(channel.key, true)}>
                          All
                        </button>
                        {" · "}
                        <button type="button" className="btn btn-link btn-sm p-0" onClick={() => column(channel.key, false)}>
                          None
                        </button>
                      </div>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.key}>
                  <td className="fw-semibold">{event.label}</td>
                  {channels.map((channel) => (
                    <td key={channel.key} className="text-center">
                      <div className="form-check form-switch d-inline-block">
                        <input
                          className="form-check-input"
                          type="checkbox"
                          role="switch"
                          id={`n-${event.key}-${channel.key}`}
                          aria-label={`${event.label} by ${channel.label}`}
                          checked={matrix[event.key]?.[channel.key] ?? true}
                          disabled={readOnly}
                          onChange={(change) => set(event.key, channel.key, change.target.checked)}
                        />
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!readOnly ? (
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const result = await saveNotificationChannelsAction(matrix).catch(() => ({ ok: false, message: "Could not save the settings." }));
              setBusy(false);
              toast(result.ok ? "success" : "error", result.message);
            }}
          >
            Save Settings
          </button>
        ) : null}
      </div>
    </div>
  );
}
