"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Swal from "sweetalert2";
import { CodeMirror, languageName } from "@/components/admin/code-editor/code-mirror";
import { Modal } from "@/components/admin/modal";
import { confirmDialog, toast } from "@/lib/confirm";
import type { BackupEntry, TreeNode } from "@/lib/theme-editor/files";
import {
  backupContentAction,
  backupsAction,
  createEntryAction,
  deleteEntryAction,
  openFileAction,
  renameEntryAction,
  restoreBackupAction,
  saveFileAction,
  searchAction,
  treeAction,
  uploadAction,
} from "./actions";

interface Tab {
  path: string;
  /** Bumped when the file is loaded again from disk, so the editor starts a fresh state. */
  rev: number;
  saved: string;
  value: string;
  version: number;
}

const keyOf = (tab: Tab) => `${tab.path}#${tab.rev}`;
const folderOf = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const flatFiles = (nodes: TreeNode[]): TreeNode[] => nodes.flatMap((node) => (node.type === "directory" ? flatFiles(node.children ?? []) : [node]));
const sizeText = (size = 0) => (size < 1024 ? `${size} B` : `${(size / 1024).toFixed(1)} KB`);

async function ask(title: string, value = "", label = "Name"): Promise<string | null> {
  const result = await Swal.fire({ title, input: "text", inputValue: value, inputLabel: label, showCancelButton: true, confirmButtonText: "OK", confirmButtonColor: "#1c4179" });
  return result.isConfirmed ? String(result.value ?? "").trim() || null : null;
}

export function CodeEditor({
  theme,
  themes,
  initialTree,
  canUpdate,
  canDelete,
}: {
  theme: string;
  themes: Array<{ id: string; active: boolean }>;
  initialTree: TreeNode[];
  canUpdate: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [tree, setTree] = useState(initialTree);
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(initialTree.filter((node) => node.type === "directory").map((node) => node.path)));
  const [tabs, setTabs] = useState<Tab[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const [selected, setSelected] = useState<string>("");
  const [panel, setPanel] = useState<"explorer" | "search">("explorer");
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ path: string; line: number; text: string }>>([]);
  const [cursor, setCursor] = useState({ line: 1, column: 1 });
  const [goto, setGoto] = useState<{ line: number; id: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickText, setQuickText] = useState("");
  const [history, setHistory] = useState<{ path: string; items: BackupEntry[] } | null>(null);
  const [viewing, setViewing] = useState<{ entry: BackupEntry; content: string } | null>(null);
  const [binary, setBinary] = useState<TreeNode | null>(null);
  const upload = useRef<HTMLInputElement>(null);

  const active = tabs.find((tab) => tab.path === activePath) ?? null;
  const dirty = tabs.some((tab) => tab.value !== tab.saved);
  const files = useMemo(() => flatFiles(tree), [tree]);

  // Leaving the page with unsaved changes asks first.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const reloadTree = useCallback(async () => {
    const result = await treeAction(theme);
    if (result.ok) setTree(result.tree);
    else toast("error", result.message);
  }, [theme]);

  const openFile = useCallback(
    async (node: TreeNode | { path: string; editable?: boolean }, line?: number) => {
      setSelected(node.path);
      if (node.editable === false) {
        setBinary(files.find((file) => file.path === node.path) ?? null);
        return;
      }
      setBinary(null);
      if (tabs.some((tab) => tab.path === node.path)) {
        setActivePath(node.path);
        if (line) setGoto({ line, id: Date.now() });
        return;
      }
      const result = await openFileAction(theme, node.path);
      if (!result.ok) {
        toast("error", result.message);
        return;
      }
      setTabs((list) => [...list, { path: result.file.path, rev: 0, saved: result.file.content, value: result.file.content, version: result.file.version }]);
      setActivePath(result.file.path);
      if (line) setGoto({ line, id: Date.now() });
    },
    [files, tabs, theme],
  );

  const save = useCallback(
    async (path = activePath) => {
      const tab = tabs.find((item) => item.path === path);
      if (!tab || !canUpdate) return false;
      setSaving(true);
      const result = await saveFileAction(theme, tab.path, tab.value, tab.version);
      setSaving(false);
      if (!result.ok) {
        toast("error", result.message);
        return false;
      }
      setTabs((list) => list.map((item) => (item.path === tab.path ? { ...item, saved: tab.value, version: result.file.version } : item)));
      toast("success", result.message);
      void reloadTree();
      return true;
    },
    [activePath, canUpdate, reloadTree, tabs, theme],
  );

  const closeTab = async (path: string) => {
    const tab = tabs.find((item) => item.path === path);
    if (tab && tab.value !== tab.saved) {
      const choice = await Swal.fire({
        title: "Unsaved Changes",
        text: `Do you want to save the changes you made to ${path}?`,
        icon: "warning",
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: "Save",
        denyButtonText: "Don't Save",
        cancelButtonText: "Cancel",
        confirmButtonColor: "#1c4179",
      });
      if (choice.isDismissed) return;
      if (choice.isConfirmed && !(await save(path))) return;
    }
    const next = tabs.filter((item) => item.path !== path);
    setTabs(next);
    if (activePath === path) setActivePath(next.at(-1)?.path ?? null);
  };

  /** Loads a file again from disk into its tab (after a restore, or to drop local changes). */
  const reloadTab = async (path: string) => {
    const result = await openFileAction(theme, path);
    if (!result.ok) return toast("error", result.message);
    setTabs((list) => list.map((tab) => (tab.path === path ? { path, rev: tab.rev + 1, saved: result.file.content, value: result.file.content, version: result.file.version } : tab)));
  };

  // Ctrl+P quick open; Ctrl+S also when the editor is not focused.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const mod = event.ctrlKey || event.metaKey;
      if (mod && event.key.toLowerCase() === "p") {
        event.preventDefault();
        setQuickText("");
        setQuickOpen(true);
      } else if (mod && event.key.toLowerCase() === "s" && !(event.target as HTMLElement)?.closest?.(".cm-editor")) {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save]);

  const targetFolder = () => {
    const node = files.find((file) => file.path === selected);
    return node ? folderOf(node.path) : selected;
  };

  const create = async (type: "file" | "directory") => {
    const folder = targetFolder();
    const name = await ask(type === "file" ? `New file in /${folder}` : `New folder in /${folder}`, "", type === "file" ? "File name (e.g. about.html)" : "Folder name");
    if (!name) return;
    const result = await createEntryAction(theme, folder, name, type);
    if (!result.ok) return toast("error", result.message);
    toast("success", result.message);
    await reloadTree();
    if (folder) setExpanded((set) => new Set(set).add(folder));
    if (type === "file") void openFile({ path: result.path, editable: true });
    else setSelected(result.path);
  };

  const rename = async (node: TreeNode) => {
    const name = await ask(`Rename ${node.path}`, node.name);
    if (!name || name === node.name) return;
    const result = await renameEntryAction(theme, node.path, name);
    if (!result.ok) return toast("error", result.message);
    toast("success", result.message);
    setTabs((list) => list.map((tab) => (tab.path === node.path ? { ...tab, path: result.path, rev: tab.rev + 1 } : tab)));
    if (activePath === node.path) setActivePath(result.path);
    await reloadTree();
  };

  const remove = async (node: TreeNode) => {
    const sure = await confirmDialog({ title: `Delete ${node.path}?`, text: node.type === "file" ? "A backup is kept for 30 days and can be restored from History." : "Only empty folders can be deleted.", confirmText: "Yes, delete", danger: true });
    if (!sure) return;
    const result = await deleteEntryAction(theme, node.path);
    if (!result.ok) return toast("error", result.message);
    toast("success", result.message);
    setTabs((list) => list.filter((tab) => tab.path !== node.path));
    if (activePath === node.path) setActivePath(null);
    await reloadTree();
  };

  const showHistory = async (path: string) => {
    const result = await backupsAction(theme, path);
    if (!result.ok) return toast("error", result.message);
    setHistory({ path, items: result.backups });
  };

  const runSearch = async (event?: React.FormEvent) => {
    event?.preventDefault();
    const result = await searchAction(theme, query);
    if (result.ok) setResults(result.results);
    else toast("error", result.message);
  };

  const renderTree = (nodes: TreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      const open = expanded.has(node.path);
      return (
        <div key={node.path}>
          <div
            className={`code-editor-node d-flex align-items-center gap-1 ${selected === node.path ? "is-selected" : ""} ${activePath === node.path ? "is-open" : ""}`}
            style={{ paddingLeft: 8 + depth * 14 }}
            data-testid="tree-node"
            data-path={node.path}
          >
            <button
              type="button"
              className="code-editor-node-name btn btn-link text-start text-decoration-none p-0 flex-grow-1 text-truncate"
              onClick={() => {
                if (node.type === "directory") {
                  setSelected(node.path);
                  setExpanded((set) => {
                    const next = new Set(set);
                    if (next.has(node.path)) next.delete(node.path);
                    else next.add(node.path);
                    return next;
                  });
                } else void openFile(node);
              }}
              title={node.type === "file" ? `${node.path} · ${sizeText(node.size)}` : node.path}
            >
              <i className={`bi ${node.type === "directory" ? (open ? "bi-folder2-open text-warning" : "bi-folder-fill text-warning") : node.editable ? "bi-file-earmark-code" : "bi-file-earmark-image"} me-1`} aria-hidden="true" />
              {node.name}
            </button>
            <span className="code-editor-node-tools">
              {canUpdate ? (
                <button type="button" className="btn btn-sm p-0 px-1" title="Rename" aria-label={`Rename ${node.path}`} onClick={() => void rename(node)}>
                  <i className="bi bi-pencil" aria-hidden="true" />
                </button>
              ) : null}
              {node.type === "file" ? (
                <a className="btn btn-sm p-0 px-1" title="Download" aria-label={`Download ${node.path}`} href={`/api/admin/code-editor/download?theme=${encodeURIComponent(theme)}&path=${encodeURIComponent(node.path)}`}>
                  <i className="bi bi-download" aria-hidden="true" />
                </a>
              ) : null}
              {canDelete ? (
                <button type="button" className="btn btn-sm p-0 px-1 text-danger" title="Delete" aria-label={`Delete ${node.path}`} onClick={() => void remove(node)}>
                  <i className="bi bi-trash" aria-hidden="true" />
                </button>
              ) : null}
            </span>
          </div>
          {node.type === "directory" && open ? renderTree(node.children ?? [], depth + 1) : null}
        </div>
      );
    });

  const quickMatches = files.filter((file) => file.path.toLowerCase().includes(quickText.toLowerCase())).slice(0, 30);

  return (
    <div className="code-editor">
      <div className="code-editor-bar">
        <span className="fw-semibold me-2">
          <i className="bi bi-code-slash me-1" aria-hidden="true" />
          Code Editor
        </span>
        <select
          className="form-select form-select-sm w-auto"
          aria-label="Theme"
          value={theme}
          onChange={async (event) => {
            if (dirty && !(await confirmDialog({ title: "Leave with unsaved changes?", text: "Changes you did not save are lost.", confirmText: "Leave", danger: true }))) return;
            router.push(`/admin/code-editor?theme=${encodeURIComponent(event.target.value)}`);
          }}
        >
          {themes.map((item) => (
            <option key={item.id} value={item.id}>
              {item.id}
              {item.active ? " (live on the website)" : ""}
            </option>
          ))}
        </select>
        {themes.find((item) => item.id === theme)?.active ? <span className="badge bg-success-subtle text-success">Live theme: changes show on the website at once</span> : <span className="badge bg-secondary-subtle text-secondary">Not the website&apos;s theme</span>}
        <div className="ms-auto d-flex gap-2">
          {canUpdate ? (
            <>
              <button type="button" className="btn btn-sm btn-light border" onClick={() => void create("file")} title="New File">
                <i className="bi bi-file-earmark-plus me-1" aria-hidden="true" />
                New File
              </button>
              <button type="button" className="btn btn-sm btn-light border" onClick={() => void create("directory")} title="New Folder">
                <i className="bi bi-folder-plus me-1" aria-hidden="true" />
                New Folder
              </button>
              <button type="button" className="btn btn-sm btn-light border" onClick={() => upload.current?.click()} title="Upload">
                <i className="bi bi-upload me-1" aria-hidden="true" />
                Upload
              </button>
              <input
                ref={upload}
                type="file"
                multiple
                hidden
                data-testid="upload-input"
                onChange={async (event) => {
                  const chosen = [...(event.target.files ?? [])];
                  event.target.value = "";
                  if (!chosen.length) return;
                  const form = new FormData();
                  form.set("theme", theme);
                  form.set("folder", targetFolder());
                  for (const file of chosen) form.append("files", file);
                  const result = await uploadAction(form);
                  toast(result.ok ? "success" : "error", result.message);
                  if (result.ok) await reloadTree();
                }}
              />
            </>
          ) : null}
          {active ? (
            <button type="button" className="btn btn-sm btn-light border" onClick={() => void showHistory(active.path)} title="History">
              <i className="bi bi-clock-history me-1" aria-hidden="true" />
              History
            </button>
          ) : null}
          {canUpdate ? (
            <button type="button" className="btn btn-sm btn-primary" disabled={!active || active.value === active.saved || saving} onClick={() => void save()}>
              {saving ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : <i className="bi bi-save me-1" aria-hidden="true" />}
              Save
            </button>
          ) : null}
        </div>
      </div>

      <div className="code-editor-body">
        <aside className="code-editor-side">
          <div className="code-editor-side-tabs">
            <button type="button" className={panel === "explorer" ? "active" : ""} onClick={() => setPanel("explorer")} title="Explorer">
              <i className="bi bi-files me-1" aria-hidden="true" />
              Explorer
            </button>
            <button type="button" className={panel === "search" ? "active" : ""} onClick={() => setPanel("search")} title="Search">
              <i className="bi bi-search me-1" aria-hidden="true" />
              Search
            </button>
          </div>
          {panel === "explorer" ? (
            <div className="code-editor-tree" data-testid="explorer">
              <div className="code-editor-tree-root" onClick={() => setSelected("")}>
                {theme.toUpperCase()}
              </div>
              {renderTree(tree)}
            </div>
          ) : (
            <div className="p-2">
              <form onSubmit={(event) => void runSearch(event)}>
                <input className="form-control form-control-sm" placeholder="Search..." aria-label="Search in files" value={query} onChange={(event) => setQuery(event.target.value)} />
              </form>
              <div className="small text-body-secondary my-1">{results.length ? `${results.length} result(s)` : query ? "Press Enter to search" : ""}</div>
              <div className="code-editor-results">
                {results.map((item, index) => (
                  <button key={`${item.path}:${item.line}:${index}`} type="button" className="btn btn-link text-start text-decoration-none d-block w-100 p-1 small" onClick={() => void openFile({ path: item.path, editable: true }, item.line)} data-testid="search-result">
                    <div className="fw-semibold text-body text-truncate">
                      {item.path}:{item.line}
                    </div>
                    <div className="text-body-secondary text-truncate font-monospace">{item.text}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>

        <section className="code-editor-main">
          {tabs.length ? (
            <div className="code-editor-tabs" role="tablist">
              {tabs.map((tab) => (
                <div key={tab.path} className={`code-editor-tab ${tab.path === activePath ? "active" : ""}`} role="tab" aria-selected={tab.path === activePath} data-testid="editor-tab">
                  <button type="button" className="btn btn-link p-0 text-decoration-none text-reset" onClick={() => setActivePath(tab.path)} title={tab.path}>
                    {tab.path.split("/").pop()}
                    {tab.value !== tab.saved ? <span className="code-editor-dirty" title="Unsaved changes" data-testid="dirty-dot"> ●</span> : null}
                  </button>
                  <button type="button" className="btn btn-link p-0 ms-2 text-reset" aria-label={`Close ${tab.path}`} onClick={() => void closeTab(tab.path)}>
                    <i className="bi bi-x" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
          <div className="code-editor-area">
            {binary ? (
              <div className="code-editor-welcome">
                <i className="bi bi-file-earmark-image fs-1 text-body-secondary" aria-hidden="true" />
                <div className="fw-semibold mt-2">{binary.path}</div>
                <div className="small text-body-secondary mb-3">{sizeText(binary.size)} · images, fonts and videos are not edited here</div>
                <a className="btn btn-sm btn-outline-primary" href={`/api/admin/code-editor/download?theme=${encodeURIComponent(theme)}&path=${encodeURIComponent(binary.path)}`}>
                  <i className="bi bi-download me-1" aria-hidden="true" />
                  Download
                </a>
              </div>
            ) : active ? (
              <CodeMirror
                docKey={keyOf(active)}
                path={active.path}
                initial={active.value}
                readOnly={!canUpdate}
                onChange={(key, value) => setTabs((list) => list.map((tab) => (keyOf(tab) === key ? { ...tab, value } : tab)))}
                onCursor={(line, column) => setCursor({ line, column })}
                onSave={() => void save()}
                goto={goto}
              />
            ) : (
              <div className="code-editor-welcome">
                <i className="bi bi-code-square fs-1 text-body-secondary" aria-hidden="true" />
                <div className="fs-5 fw-semibold mt-2">Code Editor</div>
                <div className="text-body-secondary mb-3">Select a file from the explorer to start editing</div>
                <div className="small text-body-secondary">
                  <div>
                    <kbd>Ctrl</kbd> + <kbd>S</kbd> Save
                  </div>
                  <div>
                    <kbd>Ctrl</kbd> + <kbd>P</kbd> Quick Open
                  </div>
                  <div>
                    <kbd>Ctrl</kbd> + <kbd>/</kbd> Toggle Comment
                  </div>
                  <div>
                    <kbd>Ctrl</kbd> + <kbd>F</kbd> Find in file
                  </div>
                </div>
              </div>
            )}
          </div>
          <div className="code-editor-status small">
            <span data-testid="cursor">{active ? `Ln ${cursor.line}, Col ${cursor.column}` : ""}</span>
            <span>UTF-8</span>
            <span>{active ? languageName(active.path) : "Plain Text"}</span>
            <span className="ms-auto">{active ? (active.value !== active.saved ? "Unsaved changes" : "Saved") : ""}</span>
          </div>
        </section>
      </div>

      {quickOpen ? (
        <Modal title="Quick Open" onClose={() => setQuickOpen(false)} footer={<button type="button" className="btn btn-secondary btn-sm" onClick={() => setQuickOpen(false)}>Cancel</button>}>
          <input
            className="form-control"
            autoFocus
            placeholder="Search files by name..."
            aria-label="Search files by name"
            value={quickText}
            onChange={(event) => setQuickText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && quickMatches[0]) {
                setQuickOpen(false);
                void openFile(quickMatches[0]);
              }
            }}
          />
          <div className="list-group list-group-flush" style={{ maxHeight: 320, overflowY: "auto" }}>
            {quickMatches.map((file) => (
              <button
                key={file.path}
                type="button"
                className="list-group-item list-group-item-action small"
                onClick={() => {
                  setQuickOpen(false);
                  void openFile(file);
                }}
              >
                {file.path}
              </button>
            ))}
          </div>
        </Modal>
      ) : null}

      {history ? (
        <Modal title={`History: ${history.path}`} onClose={() => setHistory(null)} footer={<button type="button" className="btn btn-secondary btn-sm" onClick={() => setHistory(null)}>Close</button>}>
          <div className="small text-body-secondary">Copies saved before each change, kept for 30 days.</div>
          {history.items.length === 0 ? (
            <div className="text-body-secondary small py-3 text-center">No backups yet. One is made each time this file is saved.</div>
          ) : (
            <div className="list-group" style={{ maxHeight: 360, overflowY: "auto" }}>
              {history.items.map((entry) => (
                <div key={entry.id} className="list-group-item d-flex align-items-center justify-content-between gap-2 small" data-testid="backup-row">
                  <div>
                    <div className="fw-semibold">{new Date(entry.at).toLocaleString("en-GB")}</div>
                    <div className="text-body-secondary">
                      before {entry.action} by {entry.by || "admin"} · {sizeText(entry.size)}
                    </div>
                  </div>
                  <div className="d-flex gap-1">
                    <button
                      type="button"
                      className="btn btn-sm btn-light border"
                      onClick={async () => {
                        const result = await backupContentAction(theme, history.path, entry.id);
                        if (result.ok) setViewing({ entry, content: result.content });
                        else toast("error", result.message);
                      }}
                    >
                      View
                    </button>
                    {canUpdate ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={async () => {
                          const tab = tabs.find((item) => item.path === history.path);
                          const text = tab && tab.value !== tab.saved ? "Your unsaved changes to this file are dropped." : "The current content is backed up first.";
                          if (!(await confirmDialog({ title: "Restore this backup?", text, confirmText: "Yes, restore" }))) return;
                          const result = await restoreBackupAction(theme, history.path, entry.id);
                          toast(result.ok ? "success" : "error", result.message);
                          if (!result.ok) return;
                          if (tab) await reloadTab(history.path);
                          else await openFile({ path: history.path, editable: true });
                          setHistory(null);
                          void reloadTree();
                        }}
                      >
                        Restore
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      ) : null}

      {viewing ? (
        <Modal title={`Backup of ${history?.path ?? ""}`} onClose={() => setViewing(null)} footer={<button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewing(null)}>Close</button>}>
          <div className="small text-body-secondary">{new Date(viewing.entry.at).toLocaleString("en-GB")}</div>
          <pre className="bg-body-tertiary border rounded p-2 small mb-0" style={{ maxHeight: 400, overflow: "auto" }} data-testid="backup-content">
            {viewing.content}
          </pre>
        </Modal>
      ) : null}
    </div>
  );
}
