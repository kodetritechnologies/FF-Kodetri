"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Modal } from "@/components/admin/modal";
import { confirmDialog, toast } from "@/lib/confirm";
import type { RedisFolder, RedisKeyRow } from "@/lib/system/redis-browser";
import {
  browseRedisAction,
  clearCacheKeyAction,
  clearWebsiteCacheAction,
  deleteRedisFolderAction,
  deleteRedisKeysAction,
  flushRedisAction,
  memoryKeysAction,
  readRedisKeyAction,
} from "./actions";

type Overview = { version: string; memory: string; uptimeDays: number; appKeys: number; truncated: boolean; prefix: string; db: number } | { error: string } | null;
type MemoryInfo = { size: number; max: number; ttlMs: number; keys: string[] };

const ttlText = (ms: number) => (ms === -1 ? "No expiry" : ms < 0 ? "—" : ms < 60_000 ? `${Math.ceil(ms / 1000)}s` : ms < 3_600_000 ? `${Math.round(ms / 60_000)}m` : `${Math.round(ms / 3_600_000)}h`);
const sizeText = (value: number) => (value < 1024 ? `${value} B` : `${(value / 1024).toFixed(1)} KB`);

export function CacheManager({ memory: initialMemory, redisOn, redis, canManage }: { memory: MemoryInfo; redisOn: boolean; redis: Overview; canManage: boolean }) {
  const router = useRouter();
  const [memory, setMemory] = useState(initialMemory);
  const [pattern, setPattern] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [path, setPath] = useState("");
  const [listing, setListing] = useState<{ folders: RedisFolder[]; keys: RedisKeyRow[]; total: number; truncated: boolean } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [viewing, setViewing] = useState<{ key: string; type: string; ttl: number; value: string } | null>(null);
  const [filter, setFilter] = useState("");

  const run = async (work: () => Promise<{ ok: boolean; message: string }>) => {
    setBusy(true);
    const result = await work().catch(() => ({ ok: false, message: "Something went wrong. Please try again." }));
    setBusy(false);
    toast(result.ok ? "success" : "error", result.message);
    return result.ok;
  };

  const refreshMemory = async () => {
    const result = await memoryKeysAction();
    if (result.ok) setMemory(result.info);
  };

  const open = useCallback(async (next: string) => {
    const result = await browseRedisAction(next);
    if (!result.ok) {
      toast("error", result.message);
      return;
    }
    setPath(next);
    setSelected([]);
    setListing(result.result);
  }, []);

  useEffect(() => {
    if (!redisOn || !redis || "error" in redis) return;
    const timer = setTimeout(() => void open(""), 0);
    return () => clearTimeout(timer);
  }, [open, redis, redisOn]);

  const after = async () => {
    await refreshMemory();
    if (listing) await open(path);
    router.refresh();
  };

  const crumbs = path ? path.split(":") : [];
  const shownKeys = memory.keys.filter((key) => !filter || key.includes(filter));

  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">Cache &amp; Redis</h1>
          <div className="small text-body-secondary">Website data is cached for speed and cleared by itself when content changes. Use this screen when something still looks old.</div>
        </div>
      </div>

      <div className="row g-3 mb-3">
        <div className="col-md-4">
          <div className="card h-100">
            <div className="card-body">
              <div className="text-body-secondary small">Memory cache (this server process)</div>
              <div className="fs-4 fw-semibold" data-testid="memory-size">
                {memory.size} / {memory.max}
              </div>
              <div className="small text-body-secondary">entries, each kept up to {Math.round(memory.ttlMs / 1000)} s</div>
            </div>
          </div>
        </div>
        <div className="col-md-8">
          <div className="card h-100">
            <div className="card-body">
              <div className="text-body-secondary small">Redis</div>
              {!redisOn ? (
                <>
                  <div className="fs-5 fw-semibold">Off</div>
                  <div className="small text-body-secondary">The cache lives in memory only. Fine for one server; with several, set REDIS_ENABLED=true in .env.local.</div>
                </>
              ) : redis && "error" in redis ? (
                <>
                  <div className="fs-5 fw-semibold text-danger">Not reachable</div>
                  <div className="small text-danger">{redis.error}</div>
                </>
              ) : redis ? (
                <div className="d-flex flex-wrap gap-4">
                  <div>
                    <div className="fs-5 fw-semibold" data-testid="redis-keys">
                      {redis.appKeys}
                      {redis.truncated ? "+" : ""}
                    </div>
                    <div className="small text-body-secondary">keys of this app</div>
                  </div>
                  <div>
                    <div className="fs-5 fw-semibold">{redis.memory}</div>
                    <div className="small text-body-secondary">memory used (whole server)</div>
                  </div>
                  <div>
                    <div className="fs-5 fw-semibold">{redis.version}</div>
                    <div className="small text-body-secondary">
                      version · up {redis.uptimeDays} day(s) · DB {redis.db}
                    </div>
                  </div>
                  <div>
                    <code>{redis.prefix || "(no prefix)"}</code>
                    <div className="small text-body-secondary">key prefix</div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      {canManage ? (
        <div className="row g-3 mb-3">
          <div className="col-lg-6">
            <div className="card h-100">
              <div className="card-header bg-white fw-semibold">
                <i className="bi bi-globe text-primary me-2" aria-hidden="true" />
                Clear Website Cache
              </div>
              <div className="card-body d-flex flex-column">
                <p className="text-body-secondary small">Removes every cached page, post, menu and setting, in memory and in Redis. Visitors get fresh pages at once; sign-ins are not affected.</p>
                <div className="mt-auto text-end">
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => (await run(clearWebsiteCacheAction)) && (await after())}>
                    <i className="bi bi-eraser me-1" aria-hidden="true" />
                    Clear Cache
                  </button>
                </div>
              </div>
            </div>
          </div>
          <div className="col-lg-6">
            <div className="card h-100">
              <div className="card-header bg-white fw-semibold">
                <i className="bi bi-key text-info me-2" aria-hidden="true" />
                Clear Specific Key
              </div>
              <form
                className="card-body"
                onSubmit={async (event) => {
                  event.preventDefault();
                  if (await run(() => clearCacheKeyAction(pattern))) {
                    setPattern("");
                    await after();
                  }
                }}
              >
                <label htmlFor="cache-key" className="form-label small fw-semibold">
                  Cache Key
                </label>
                <div className="input-group">
                  <span className="input-group-text">
                    <i className="bi bi-search" aria-hidden="true" />
                  </span>
                  <input id="cache-key" className="form-control" placeholder="e.g. site:page:about or site:blog:*" value={pattern} onChange={(event) => setPattern(event.target.value)} required />
                  <button type="submit" className="btn btn-info text-white" disabled={busy}>
                    <i className="bi bi-trash me-1" aria-hidden="true" />
                    Delete Key
                  </button>
                </div>
                <div className="form-text">* matches anything. Keys: site:page:&lt;slug&gt;, site:blog:&lt;slug&gt;, site:menu:&lt;location&gt;, site:setting:&lt;name&gt;, settings:site.</div>
              </form>
            </div>
          </div>
        </div>
      ) : null}

      <div className="card mb-3">
        <div className="card-header bg-white d-flex align-items-center justify-content-between gap-2">
          <span className="fw-semibold">Memory cache keys</span>
          <div className="d-flex gap-2">
            <input className="form-control form-control-sm" style={{ maxWidth: 220 }} placeholder="Filter keys" aria-label="Filter keys" value={filter} onChange={(event) => setFilter(event.target.value)} />
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => void refreshMemory()} aria-label="Refresh keys">
              <i className="bi bi-arrow-clockwise" aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="card-body py-2" style={{ maxHeight: 240, overflowY: "auto" }} data-testid="memory-keys">
          {shownKeys.length === 0 ? (
            <div className="text-body-secondary small py-2">The memory cache is empty. It fills as pages are visited.</div>
          ) : (
            shownKeys.map((key) => (
              <code key={key} className="d-inline-block me-2 mb-1 px-2 py-1 bg-body-tertiary rounded small text-body">
                {key}
              </code>
            ))
          )}
        </div>
      </div>

      {redisOn && listing ? (
        <div className="card mb-3">
          <div className="card-header bg-white d-flex flex-wrap align-items-center justify-content-between gap-2">
            <nav aria-label="Redis folders" className="small">
              <button type="button" className="btn btn-link btn-sm p-0" onClick={() => void open("")}>
                All keys
              </button>
              {crumbs.map((part, index) => (
                <span key={index}>
                  {" "}
                  /{" "}
                  <button type="button" className="btn btn-link btn-sm p-0" onClick={() => void open(crumbs.slice(0, index + 1).join(":"))}>
                    {part}
                  </button>
                </span>
              ))}
              <span className="text-body-secondary ms-2">
                ({listing.total}
                {listing.truncated ? "+" : ""} keys)
              </span>
            </nav>
            {canManage ? (
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  disabled={busy || selected.length === 0}
                  onClick={async () => {
                    if (await confirmDialog({ title: `Delete ${selected.length} key(s)?`, confirmText: "Yes, delete", danger: true })) if (await run(() => deleteRedisKeysAction(selected))) await after();
                  }}
                >
                  Delete selected ({selected.length})
                </button>
                {path ? (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    disabled={busy}
                    onClick={async () => {
                      if (await confirmDialog({ title: `Delete everything in ${path}?`, text: "Every key in this folder and below it is removed.", confirmText: "Yes, delete", danger: true }))
                        if (await run(() => deleteRedisFolderAction(path))) await open(crumbs.slice(0, -1).join(":"));
                    }}
                  >
                    Delete folder
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>
          <div className="table-responsive">
            <table className="table table-sm align-middle mb-0 small">
              <thead>
                <tr>
                  <th style={{ width: 32 }} />
                  <th>Key</th>
                  <th>Type</th>
                  <th>Size/Count</th>
                  <th>Expires in</th>
                  <th className="text-end">Actions</th>
                </tr>
              </thead>
              <tbody>
                {listing.folders.map((folder) => (
                  <tr key={folder.path} data-testid="redis-folder">
                    <td>
                      <i className="bi bi-folder-fill text-warning" aria-hidden="true" />
                    </td>
                    <td colSpan={2}>
                      <button type="button" className="btn btn-link btn-sm p-0" onClick={() => void open(folder.path)}>
                        {folder.name}:
                      </button>
                    </td>
                    <td>{folder.keys} keys</td>
                    <td />
                    <td />
                  </tr>
                ))}
                {listing.keys.map((row) => (
                  <tr key={row.key} data-testid="redis-key">
                    <td>
                      {canManage ? (
                        <input
                          type="checkbox"
                          className="form-check-input"
                          aria-label={`Select ${row.key}`}
                          checked={selected.includes(row.key)}
                          onChange={(event) => setSelected((list) => (event.target.checked ? [...list, row.key] : list.filter((key) => key !== row.key)))}
                        />
                      ) : null}
                    </td>
                    <td>
                      <code className="text-body text-break">{row.key}</code>
                    </td>
                    <td>
                      <span className="badge bg-secondary-subtle text-secondary">{row.type}</span>
                    </td>
                    <td>{sizeText(row.size)}</td>
                    <td>{ttlText(row.ttl)}</td>
                    <td className="text-end text-nowrap">
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost-primary"
                        title="View"
                        aria-label={`View ${row.key}`}
                        onClick={async () => {
                          const result = await readRedisKeyAction(row.key);
                          if (result.ok) setViewing({ key: row.key, ...result.result });
                          else toast("error", result.message);
                        }}
                      >
                        <i className="bi bi-eye" aria-hidden="true" />
                      </button>
                      {canManage ? (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost-danger"
                          title="Delete Key"
                          aria-label={`Delete ${row.key}`}
                          onClick={async () => {
                            if (await confirmDialog({ title: "Delete this key?", text: row.key, confirmText: "Yes, delete", danger: true })) if (await run(() => deleteRedisKeysAction([row.key]))) await after();
                          }}
                        >
                          <i className="bi bi-trash" aria-hidden="true" />
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
                {listing.folders.length + listing.keys.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center text-body-secondary py-4">
                      No keys here.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {canManage && redisOn && redis && !("error" in redis) ? (
        <div className="card border-danger">
          <div className="card-header bg-white text-danger fw-semibold">
            <i className="bi bi-exclamation-triangle me-2" aria-hidden="true" />
            Danger Zone: Flush Redis
          </div>
          <div className="card-body">
            <div className="row align-items-center g-2">
              <div className="col-md-8 small text-body-secondary">
                <strong>Warning:</strong> deletes every key of this website in Redis (prefix <code>{redis.prefix || "(none)"}</code>): the cache and the request-limit counters. Other apps on the same Redis server and the sign-in sessions (kept in MongoDB) are not touched.
              </div>
              <div className="col-md-4">
                <div className="input-group">
                  <input className="form-control" placeholder="Type CONFIRM" aria-label="Type CONFIRM" value={confirmText} onChange={(event) => setConfirmText(event.target.value)} />
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={busy || confirmText !== "CONFIRM"}
                    onClick={async () => {
                      if (await run(() => flushRedisAction(confirmText))) {
                        setConfirmText("");
                        await after();
                      }
                    }}
                  >
                    FLUSH ALL
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {viewing ? (
        <Modal
          title={viewing.key}
          onClose={() => setViewing(null)}
          footer={
            <button type="button" className="btn btn-secondary" onClick={() => setViewing(null)}>
              Close
            </button>
          }
        >
          <div className="small text-body-secondary">
            Type <span className="badge bg-secondary-subtle text-secondary">{viewing.type}</span> · expires in {ttlText(viewing.ttl)}
          </div>
          <pre className="bg-body-tertiary border rounded p-2 small mb-0" style={{ maxHeight: 360, overflow: "auto" }} data-testid="redis-value">
            {viewing.value}
          </pre>
        </Modal>
      ) : null}
    </>
  );
}
