"use client";

import { useEffect, useMemo, useState } from "react";
import { BarList, CHART_COLORS, Doughnut, MiniBars, countryLabel, sourceLabel } from "@/components/admin/charts";
import type { LiveReport } from "@/lib/analytics/stats";
import { liveTrafficAction } from "./actions";

const REFRESH_MS = 5000;
const DEVICE_COLOR: Record<string, string> = { desktop: "#4F80FF", mobile: "#FFD666", tablet: "#FF9068" };
const DEVICE_ICON: Record<string, string> = { desktop: "display", mobile: "phone", tablet: "tablet" };
const OS_ICON: Record<string, string> = { Windows: "windows", macOS: "apple", iOS: "apple", Android: "android2", Linux: "ubuntu", ChromeOS: "browser-chrome" };

function since(iso: string, now: number) {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

function Card({ title, icon, children, extra }: { title: string; icon: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className="card h-100">
      <div className="card-header bg-white d-flex align-items-center gap-2 fw-semibold">
        <i className={`bi bi-${icon} text-primary`} aria-hidden="true" /> {title}
        {extra ? <span className="ms-auto">{extra}</span> : null}
      </div>
      <div className="card-body">{children}</div>
    </div>
  );
}

/** Who is on the website right now, refreshed every 5 seconds while this tab is open. */
export function LiveTraffic({ initial }: { initial: LiveReport }) {
  const [report, setReport] = useState(initial);
  const [online, setOnline] = useState(true);
  const [device, setDevice] = useState("all");
  const [now, setNow] = useState(() => Date.parse(initial.at));

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const next = await liveTrafficAction();
          if (!stopped && next) {
            setReport(next);
            setNow(Date.parse(next.at));
            setOnline(true);
          } else if (!stopped) setOnline(false);
        } catch {
          if (!stopped) setOnline(false);
        }
      }
      if (!stopped) timer = setTimeout(tick, REFRESH_MS);
    };
    timer = setTimeout(tick, REFRESH_MS);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, []);

  // Operating systems, filtered by device type, with the browser versions used on each.
  const osRows = useMemo(() => {
    const rows = report.visitors.filter((row) => device === "all" || row.device === device);
    const families = new Map<string, { count: number; versions: Map<string, number> }>();
    for (const row of rows) {
      const family = families.get(row.os) ?? { count: 0, versions: new Map() };
      family.count++;
      family.versions.set(row.browser, (family.versions.get(row.browser) ?? 0) + 1);
      families.set(row.os, family);
    }
    return [...families].map(([name, value]) => ({ name, count: value.count, versions: [...value.versions].sort((a, b) => b[1] - a[1]).slice(0, 4) })).sort((a, b) => b.count - a.count);
  }, [report.visitors, device]);

  const deviceCount = (name: string) => report.devices.find((row) => row.name === name)?.count ?? 0;

  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Live Traffic</h1>
          <div className="text-body-secondary small">Visitors with the website open in the last minute. Updates every 5 seconds.</div>
        </div>
        <span className={`badge rounded-pill ${online ? "text-bg-success" : "text-bg-danger"} fs-6`} id="socket-status" aria-live="polite">
          {online ? (
            <>
              <span className="live-dot me-2" style={{ background: "#fff", marginLeft: 0 }} aria-hidden="true" /> Live Feed
            </>
          ) : (
            "Disconnected"
          )}
        </span>
      </div>
      {report.active === 0 ? (
        <div className="alert alert-info small py-2" data-testid="live-admin-note">
          <i className="bi bi-info-circle me-2" aria-hidden="true" />
          Visits from a browser that is signed in to this admin panel are not counted, so your own visits do not show here. To check, open the website in a private window or another browser.
        </div>
      ) : null}

      <div className="row g-3 mb-3">
        <div className="col-lg-4">
          <Card title="Realtime Visitor Monitoring" icon="activity">
            <div className="text-center mb-3">
              <div className="an-big" data-testid="live-count">
                {report.active}
              </div>
              <div className="text-body-secondary">Active users right now</div>
            </div>
            <div className="row text-center g-2 mb-3">
              {(["desktop", "mobile", "tablet"] as const).map((name) => (
                <div key={name} className="col-4">
                  <i className={`bi bi-${DEVICE_ICON[name]} fs-4`} style={{ color: DEVICE_COLOR[name] }} aria-hidden="true" />
                  <div className="fw-semibold">{deviceCount(name)}</div>
                  <div className="small text-body-secondary text-capitalize">{name}</div>
                </div>
              ))}
            </div>
            <div className="small text-body-secondary mb-1">Page views per minute (last 30 minutes)</div>
            <MiniBars values={report.viewsLast30} />
          </Card>
        </div>
        <div className="col-lg-8">
          <Card title="Active users by Country" icon="geo-alt">
            <BarList
              items={report.countries.map((row) => {
                const country = countryLabel(row.code);
                return { key: row.code || "unknown", value: row.count, label: <><span className="me-2">{country.flag}</span>{country.name}</> };
              })}
              empty="No one is on the website right now."
            />
          </Card>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-8">
          <Card title="Sessions by Browser" icon="window">
            <BarList items={report.browsers.map((row) => ({ key: row.name, value: row.count, label: row.name }))} color="#4F80FF" empty="No active users" />
          </Card>
        </div>
        <div className="col-lg-4">
          <Card title="Users by Device category" icon="phone">
            <Doughnut segments={(["desktop", "mobile", "tablet"] as const).map((name) => ({ label: name[0].toUpperCase() + name.slice(1), value: deviceCount(name), color: DEVICE_COLOR[name] }))} />
          </Card>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-8">
          <Card
            title="Device Models & OS Versions"
            icon="gear"
            extra={
              <div className="btn-group btn-group-sm" role="group" aria-label="Device filter">
                {[
                  ["all", "All Devices"],
                  ["mobile", "Mobile"],
                  ["tablet", "Tablet"],
                  ["desktop", "Desktop"],
                ].map(([value, label]) => (
                  <button key={value} type="button" className={`btn ${device === value ? "btn-primary" : "btn-outline-primary"}`} onClick={() => setDevice(value)}>
                    {label}
                  </button>
                ))}
              </div>
            }
          >
            {osRows.length === 0 ? (
              <div className="text-body-secondary small text-center py-3">No active users</div>
            ) : (
              <div className="row g-3">
                {osRows.map((row) => (
                  <div key={row.name} className="col-md-6">
                    <div className="border rounded p-2 h-100">
                      <div className="d-flex align-items-center gap-2 mb-1">
                        <i className={`bi bi-${OS_ICON[row.name.split(" ")[0]] ?? "cpu"}`} aria-hidden="true" />
                        <span className="fw-semibold">{row.name}</span>
                        <span className="ms-auto small text-body-secondary">{row.count} users</span>
                      </div>
                      <BarList items={row.versions.map(([name, count]) => ({ key: name, value: count, label: name }))} color={CHART_COLORS[5]} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
        <div className="col-lg-4">
          <Card title="Traffic Sources" icon="signpost-split">
            <BarList items={report.sources.map((row) => ({ key: row.name, value: row.count, label: sourceLabel(row.name) }))} color={CHART_COLORS[2]} empty="No active users" />
          </Card>
        </div>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-lg-5">
          <Card title="Page Title And Screens" icon="window-stack">
            {report.pages.length === 0 ? (
              <div className="text-body-secondary small text-center py-3">No active users</div>
            ) : (
              <table className="table table-sm align-middle mb-0">
                <thead>
                  <tr>
                    <th>Page title</th>
                    <th className="text-end">Active Users</th>
                  </tr>
                </thead>
                <tbody>
                  {report.pages.map((row) => (
                    <tr key={row.path}>
                      <td>
                        <div className="text-truncate" style={{ maxWidth: 280 }}>{row.title || row.path}</div>
                        <div className="small text-body-secondary font-monospace text-truncate" style={{ maxWidth: 280 }}>{row.path}</div>
                      </td>
                      <td className="text-end fw-semibold">{row.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
        <div className="col-lg-7">
          <Card title="Active Visitors" icon="people">
            <div className="table-responsive">
              <table className="table table-sm align-middle mb-0">
                <thead>
                  <tr>
                    <th>Page</th>
                    <th>Location</th>
                    <th>Device</th>
                    <th>Browser</th>
                    <th className="text-end">On site</th>
                  </tr>
                </thead>
                <tbody>
                  {report.visitors.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="text-center text-body-secondary py-3">
                        No one is on the website right now.
                      </td>
                    </tr>
                  ) : (
                    report.visitors.slice(0, 50).map((row, index) => {
                      const country = countryLabel(row.country);
                      return (
                        <tr key={`${row.path}-${row.since}-${index}`}>
                          <td className="small font-monospace text-break">{row.path}</td>
                          <td className="small">
                            {country.flag} {country.name}
                          </td>
                          <td className="small text-capitalize">
                            <i className={`bi bi-${DEVICE_ICON[row.device] ?? "display"} me-1`} aria-hidden="true" />
                            {row.device} · {row.os}
                          </td>
                          <td className="small">{row.browser}</td>
                          <td className="small text-end text-nowrap">{since(row.since, now)}</td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
