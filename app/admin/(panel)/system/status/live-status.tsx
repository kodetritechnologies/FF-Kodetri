"use client";

import { useEffect, useRef, useState } from "react";
import { LineChart } from "@/components/admin/charts";
import type { Health, SystemStatus } from "@/lib/system/status";

const POLL_MS = 5000;
const POINTS = 60;

const COLORS: Record<Health, string> = { good: "success", warning: "warning", critical: "danger", off: "secondary" };
const LABELS: Record<Health, string> = { good: "Healthy", warning: "Warning", critical: "Critical", off: "Off" };

function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let size = value / 1024;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit++;
  }
  return `${size.toFixed(size >= 100 ? 0 : 1)} ${units[unit]}`;
}

function duration(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return days ? `${days}d ${hours}h` : hours ? `${hours}h ${minutes}m` : `${minutes}m ${seconds % 60}s`;
}

/** Same text on the server and in the browser: fixed format, the website's time zone. */
const clock = (timeZone: string) => {
  const format = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone });
  return (iso: string) => format.format(new Date(iso));
};

function Meter({ title, percent, detail, status, testId }: { title: string; percent: number; detail: string; status: Health; testId: string }) {
  return (
    <div className="col-sm-6 col-xl-3">
      <div className={`card text-white bg-${COLORS[status]} h-100`} data-testid={testId}>
        <div className="card-body">
          <div className="fs-3 fw-semibold">{percent}%</div>
          <div>{title}</div>
          <div className="small opacity-75">{detail}</div>
          <div className="progress progress-thin mt-2 bg-white bg-opacity-25" role="progressbar" aria-label={title} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
            <div className="progress-bar bg-white" style={{ width: `${Math.min(100, percent)}%` }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="d-flex justify-content-between py-1 border-bottom small">
      <span className="text-body-secondary">{label}</span>
      <span className="fw-semibold text-end">{value}</span>
    </div>
  );
}

const Badge = ({ status, text }: { status: Health; text?: string }) => <span className={`badge rounded-pill bg-${COLORS[status]}`}>{text ?? LABELS[status]}</span>;

export function LiveStatus({ initial, timezone }: { initial: SystemStatus; timezone: string }) {
  const time = clock(timezone);
  const [data, setData] = useState(initial);
  const [live, setLive] = useState(true);
  const [paused, setPaused] = useState(false);
  const [history, setHistory] = useState<Array<{ at: string; cpu: number; ram: number }>>([{ at: initial.at, cpu: initial.cpu.percent, ram: initial.memory.percent }]);
  const pausedRef = useRef(paused);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    let stopped = false;
    const tick = async () => {
      if (pausedRef.current || document.hidden) return;
      try {
        const response = await fetch("/api/admin/system/status", { cache: "no-store" });
        if (!response.ok) throw new Error(String(response.status));
        const next = ((await response.json()) as { data: SystemStatus }).data;
        if (stopped) return;
        setData(next);
        setLive(true);
        setHistory((list) => [...list, { at: next.at, cpu: next.cpu.percent, ram: next.memory.percent }].slice(-POINTS));
      } catch {
        if (!stopped) setLive(false);
      }
    };
    const timer = setInterval(() => void tick(), POLL_MS);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, []);

  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Live System Status</h1>
          <div className="small text-body-secondary">
            Status:{" "}
            <span className={`badge ${paused ? "bg-secondary" : live ? "bg-success" : "bg-danger"}`} data-testid="live-badge">
              {paused ? "Paused" : live ? "Live" : "Disconnected"}
            </span>
            &nbsp;|&nbsp; Updated: <span data-testid="updated">{time(data.at)}</span> &nbsp;|&nbsp; refreshes every 5 seconds
          </div>
        </div>
        <div className="d-flex align-items-center gap-2">
          <span className={`badge fs-6 bg-${COLORS[data.overall]}`} data-testid="overall">
            {LABELS[data.overall].toUpperCase()}
          </span>
          <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setPaused((value) => !value)}>
            <i className={`bi ${paused ? "bi-play-fill" : "bi-pause-fill"} me-1`} aria-hidden="true" />
            {paused ? "Resume" : "Pause"}
          </button>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <Meter testId="card-cpu" title="CPU Load" percent={data.cpu.percent} status={data.cpu.status} detail={`${data.cpu.cores} Cores · load ${data.cpu.load.join(" / ")}`} />
        <Meter testId="card-ram" title="RAM Usage" percent={data.memory.percent} status={data.memory.status} detail={`${bytes(data.memory.usedBytes)} / ${bytes(data.memory.totalBytes)}`} />
        <Meter testId="card-disk" title="Disk Usage" percent={data.disk.percent} status={data.disk.status} detail={`${bytes(data.disk.usedBytes)} / ${bytes(data.disk.totalBytes)}`} />
        <div className="col-sm-6 col-xl-3">
          <div className={`card text-white bg-${COLORS[data.redis.status]} h-100`} data-testid="card-redis">
            <div className="card-body">
              <div className="fs-3 fw-semibold">{data.redis.enabled ? data.redis.memory || "—" : "Off"}</div>
              <div>Redis Memory</div>
              <div className="small opacity-75">
                {data.redis.enabled ? (data.redis.error ? data.redis.error : `${data.redis.opsPerSec ?? 0} Ops/s · ${data.redis.clients ?? 0} clients`) : "Memory cache only (REDIS_ENABLED=false)"}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-lg-8">
          <div className="card h-100">
            <div className="card-header bg-white fw-semibold">CPU and RAM — last 5 minutes (%)</div>
            <div className="card-body">
              <LineChart
                height={220}
                max={100}
                labels={history.map((point) => time(point.at))}
                series={[
                  { name: "CPU", color: "#321fdb", values: history.map((point) => point.cpu) },
                  { name: "RAM", color: "#2eb85c", values: history.map((point) => point.ram) },
                ]}
              />
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card h-100">
            <div className="card-header bg-white fw-semibold">Services Health</div>
            <div className="card-body">
              <Row label="MongoDB Status" value={<span data-testid="mongo-status"><Badge status={data.mongodb.status} text={data.mongodb.connected ? "Connected" : "Offline"} /></span>} />
              <Row label="Database ping" value={data.mongodb.pingMs === null ? "—" : `${data.mongodb.pingMs} ms`} />
              <Row label="Queries Per Second" value={data.mongodb.opsPerSec ?? "—"} />
              <Row label="Connections" value={data.mongodb.connections ?? "—"} />
              <Row label="Redis" value={<Badge status={data.redis.status} text={data.redis.enabled ? (data.redis.error ? "Offline" : `Connected${data.redis.pingMs !== null ? ` · ${data.redis.pingMs} ms` : ""}`) : "Off"} />} />
              <Row label="Network Download" value={data.network.available ? `${bytes(data.network.downBytesPerSec)}/s` : "—"} />
              <Row label="Network Upload" value={data.network.available ? `${bytes(data.network.upBytesPerSec)}/s` : "—"} />
            </div>
          </div>
        </div>
      </div>

      <div className="row g-3">
        <div className="col-md-6">
          <div className="card h-100">
            <div className="card-header bg-white fw-semibold">Website and Background Work</div>
            <div className="card-body">
              <Row label="Active visitors (last 5 minutes)" value={<span data-testid="active-visitors">{data.visitors.active}</span>} />
              <Row label="Jobs waiting" value={data.jobs.queued} />
              <Row label="Jobs running" value={data.jobs.running} />
              <Row label="Jobs failed (24 h)" value={data.jobs.failed ? <span className="text-danger">{data.jobs.failed}</span> : 0} />
            </div>
          </div>
        </div>
        <div className="col-md-6">
          <div className="card h-100">
            <div className="card-header bg-white fw-semibold">Server and App</div>
            <div className="card-body">
              <Row label="Server" value={`${data.server.hostname} · ${data.server.platform}`} />
              <Row label="Server up for" value={duration(data.server.uptimeSeconds)} />
              <Row label="App up for" value={duration(data.process.uptimeSeconds)} />
              <Row label="App memory (RSS)" value={bytes(data.process.rssBytes)} />
              <Row label="Heap used" value={`${bytes(data.process.heapUsedBytes)} / ${bytes(data.process.heapTotalBytes)}`} />
              <Row label="Node.js" value={`${data.process.node} · pid ${data.process.pid}`} />
              {data.mongodb.version ? <Row label="MongoDB version" value={data.mongodb.version} /> : null}
              {data.redis.version ? <Row label="Redis version" value={data.redis.version} /> : null}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
