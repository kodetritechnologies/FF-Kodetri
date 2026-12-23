"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { BarList, CHART_COLORS, ColumnChart, Doughnut, LineChart } from "@/components/admin/charts";
import { Modal } from "@/components/admin/modal";
import type { QueryResult, QuerySpec } from "@/lib/ai-dashboard/query";
import { confirmDialog, toast } from "@/lib/confirm";
import { askAction, deleteWidgetAction, moveWidgetAction, runWidgetAction, saveWidgetAction, updateWidgetAction, type Answer } from "./actions";

export interface WidgetView {
  id: string;
  title: string;
  prompt: string;
  width: number;
  spec: QuerySpec | null;
  description: string;
  result: QueryResult | null;
  error: string;
}

const CHART_OPTIONS = [
  { value: "auto", label: "Auto" },
  { value: "number", label: "Number" },
  { value: "table", label: "Table" },
  { value: "bar", label: "Bar" },
  { value: "line", label: "Line" },
  { value: "doughnut", label: "Doughnut" },
];
const WIDTH_OPTIONS = [
  { value: 4, label: "One third" },
  { value: 6, label: "Half" },
  { value: 12, label: "Full width" },
];
const EXAMPLES = [
  "Unique visitors per day in the last 30 days",
  "Top 10 pages this month",
  "Visitors by country",
  "Traffic by device as a doughnut",
  "How many inquiries this month?",
  "Form submissions per form",
  "Failed admin sign-ins in the last 7 days",
  "Latest 10 support tickets",
];

/** Draws an answer in the chart the plan says. */
export function ResultView({ result, chart, overTime = false }: { result: QueryResult; chart: QuerySpec["chart"]; overTime?: boolean }) {
  if (result.type === "number")
    return (
      <div className="text-center py-3">
        <div className="display-5 fw-semibold" data-testid="result-number">
          {result.value.toLocaleString()}
        </div>
        <div className="small text-body-secondary">{result.label}</div>
      </div>
    );
  if (result.type === "rows")
    return result.rows.length === 0 ? (
      <div className="text-body-secondary small text-center py-3">No records found.</div>
    ) : (
      <div className="table-responsive">
        <table className="table table-sm small mb-0" data-testid="result-table">
          <thead>
            <tr>
              {result.columns.map((column) => (
                <th key={column.name}>{column.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, index) => (
              <tr key={index}>
                {result.columns.map((column) => (
                  <td key={column.name} className="text-break">
                    {row[column.name]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  if (result.values.length === 0) return <div className="text-body-secondary small text-center py-3">No data for this period.</div>;
  if (chart === "line") return <LineChart height={220} labels={result.labels} series={[{ name: result.label, color: CHART_COLORS[0], values: result.values }]} />;
  if (chart === "doughnut")
    return (
      <div className="d-flex flex-wrap align-items-center justify-content-center gap-3">
        <Doughnut segments={result.labels.map((label, index) => ({ label, value: result.values[index], color: CHART_COLORS[index % CHART_COLORS.length] }))} />
        <ul className="list-unstyled small mb-0">
          {result.labels.map((label, index) => (
            <li key={label}>
              <span className="d-inline-block rounded-circle me-1" style={{ width: 8, height: 8, background: CHART_COLORS[index % CHART_COLORS.length] }} />
              {label}: <strong>{result.values[index].toLocaleString()}</strong>
            </li>
          ))}
        </ul>
      </div>
    );
  if (chart === "table")
    return (
      <table className="table table-sm small mb-0" data-testid="result-table">
        <tbody>
          {result.labels.map((label, index) => (
            <tr key={`${label}-${index}`}>
              <td>{label}</td>
              <td className="text-end fw-semibold">{result.values[index].toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  // Dates read left to right; rankings read top to bottom.
  if (overTime) return <ColumnChart labels={result.labels} values={result.values} name={result.label} />;
  return <BarList items={result.labels.map((label, index) => ({ label, key: `${label}-${index}`, value: result.values[index] }))} />;
}

export function AiDashboard({ widgets, aiOn }: { widgets: WidgetView[]; aiOn: boolean }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [chart, setChart] = useState("auto");
  const [width, setWidth] = useState(6);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<(Answer & { prompt: string }) | null>(null);
  const [live, setLive] = useState<Record<string, Partial<WidgetView>>>({});
  const [editing, setEditing] = useState<WidgetView | null>(null);
  const [edit, setEdit] = useState({ title: "", chart: "auto", width: 6, prompt: "" });

  const ask = async (question = prompt) => {
    setBusy(true);
    setAnswer(null);
    const result = await askAction(question, chart).catch(() => ({ ok: false as const, message: "Something went wrong. Please try again." }));
    setBusy(false);
    if (!result.ok) return toast("error", result.message);
    setAnswer({ ...result, prompt: question });
  };

  const save = async () => {
    if (!answer) return;
    setBusy(true);
    const result = await saveWidgetAction({ prompt: answer.prompt, spec: answer.spec, width });
    setBusy(false);
    toast(result.ok ? "success" : "error", result.message);
    if (result.ok) {
      setAnswer(null);
      setPrompt("");
      router.refresh();
    }
  };

  const refresh = async (id: string) => {
    const result = await runWidgetAction(id);
    if (!result.ok) return toast("error", result.message);
    setLive((map) => ({ ...map, [id]: { spec: result.spec, description: result.description, result: result.result, error: "" } }));
  };

  return (
    <>
      <div className="page-bar">
        <div>
          <h1 className="page-title mb-0">AI Dashboard</h1>
          <div className="small text-body-secondary">Ask a question about your website in your own words. The answer becomes a card you can keep.</div>
        </div>
      </div>

      <div className="card mb-4">
        <div className="card-body u-stack">
          {!aiOn ? (
            <div className="alert alert-warning mb-0 small">
              AI is not set up, so new questions cannot be asked. Switch it on under the gear icon → <Link href="/admin/setting/credentials">Credentials Setting → AI</Link>. Saved cards keep working.
            </div>
          ) : null}
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void ask();
            }}
          >
            <label htmlFor="ai-question" className="form-label fw-semibold">
              <i className="bi bi-stars me-1 text-primary" aria-hidden="true" />
              Ask your dashboard
            </label>
            <div className="row g-2">
              <div className="col-lg-7">
                <input id="ai-question" className="form-control" placeholder="e.g. Unique visitors per day in the last 30 days" maxLength={1000} value={prompt} disabled={!aiOn} onChange={(event) => setPrompt(event.target.value)} />
              </div>
              <div className="col-6 col-lg-2">
                <select className="form-select" aria-label="Select Type" value={chart} disabled={!aiOn} onChange={(event) => setChart(event.target.value)}>
                  {CHART_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-6 col-lg-3 d-grid">
                <button type="submit" className="btn btn-primary" disabled={!aiOn || busy || prompt.trim().length < 3}>
                  {busy && !answer ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : <i className="bi bi-send me-1" aria-hidden="true" />}
                  {busy && !answer ? "Thinking..." : "Ask"}
                </button>
              </div>
            </div>
          </form>
          {aiOn ? (
            <div className="d-flex flex-wrap gap-1">
              {EXAMPLES.map((example) => (
                <button
                  key={example}
                  type="button"
                  className="btn btn-sm btn-light border rounded-pill"
                  disabled={busy}
                  onClick={() => {
                    setPrompt(example);
                    void ask(example);
                  }}
                >
                  {example}
                </button>
              ))}
            </div>
          ) : null}

          {answer ? (
            <div className="border rounded p-3 bg-body-tertiary" data-testid="answer">
              <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                <div>
                  <div className="fw-semibold">{answer.spec.title}</div>
                  <div className="small text-body-secondary" data-testid="answer-description">
                    <i className="bi bi-info-circle me-1" aria-hidden="true" />
                    {answer.description}
                  </div>
                </div>
                <div className="d-flex gap-2 align-items-center">
                  <select className="form-select form-select-sm w-auto" aria-label="Select Columns" value={width} onChange={(event) => setWidth(Number(event.target.value))}>
                    {WIDTH_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <button type="button" className="btn btn-sm btn-success" disabled={busy} onClick={() => void save()}>
                    <i className="bi bi-plus-lg me-1" aria-hidden="true" />
                    Save to dashboard
                  </button>
                  <button type="button" className="btn btn-sm btn-light border" onClick={() => setAnswer(null)}>
                    Discard
                  </button>
                </div>
              </div>
              <div className="bg-body rounded p-2">
                <ResultView result={answer.result} chart={answer.spec.chart} overTime={answer.spec.group.by === "date"} />
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {widgets.length === 0 ? (
        <div className="text-center text-body-secondary py-5">
          <i className="bi bi-grid-1x2 fs-1" aria-hidden="true" />
          <div className="mt-2">No cards yet. Ask a question above and save the answer to build your dashboard.</div>
        </div>
      ) : (
        <div className="row g-3">
          {widgets.map((base, index) => {
            const widget = { ...base, ...live[base.id] } as WidgetView;
            return (
              <div key={widget.id} className={`col-12 col-lg-${widget.width}`}>
                <div className="card h-100" data-testid="widget">
                  <div className="card-header bg-white d-flex align-items-center justify-content-between gap-2">
                    <span className="fw-semibold text-truncate" title={widget.prompt}>
                      {widget.title}
                    </span>
                    <span className="d-flex gap-1 flex-shrink-0">
                      <button type="button" className="btn btn-sm btn-ghost-secondary" title="Refresh" aria-label={`Refresh ${widget.title}`} onClick={() => void refresh(widget.id)}>
                        <i className="bi bi-arrow-clockwise" aria-hidden="true" />
                      </button>
                      <button type="button" className="btn btn-sm btn-ghost-secondary" title="Move earlier" aria-label={`Move ${widget.title} earlier`} disabled={index === 0} onClick={async () => (await moveWidgetAction(widget.id, -1)).ok && router.refresh()}>
                        <i className="bi bi-arrow-left" aria-hidden="true" />
                      </button>
                      <button type="button" className="btn btn-sm btn-ghost-secondary" title="Move later" aria-label={`Move ${widget.title} later`} disabled={index === widgets.length - 1} onClick={async () => (await moveWidgetAction(widget.id, 1)).ok && router.refresh()}>
                        <i className="bi bi-arrow-right" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost-secondary"
                        title="Update"
                        aria-label={`Edit ${widget.title}`}
                        onClick={() => {
                          setEditing(widget);
                          setEdit({ title: widget.title, chart: widget.spec?.chart ?? "auto", width: widget.width, prompt: widget.prompt });
                        }}
                      >
                        <i className="bi bi-pencil" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-ghost-danger"
                        title="Delete"
                        aria-label={`Delete ${widget.title}`}
                        onClick={async () => {
                          if (!(await confirmDialog({ title: `Remove "${widget.title}"?`, confirmText: "Yes, remove", danger: true }))) return;
                          const result = await deleteWidgetAction(widget.id);
                          toast(result.ok ? "success" : "error", result.message);
                          if (result.ok) router.refresh();
                        }}
                      >
                        <i className="bi bi-trash" aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                  <div className="card-body">
                    {widget.error ? <div className="text-danger small">{widget.error}</div> : widget.result && widget.spec ? <ResultView result={widget.result} chart={widget.spec.chart} overTime={widget.spec.group.by === "date"} /> : null}
                  </div>
                  {widget.description ? <div className="card-footer bg-white small text-body-secondary">{widget.description}</div> : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing ? (
        <Modal
          title="Want to update query?"
          onClose={() => setEditing(null)}
          footer={
            <>
              <button type="button" className="btn btn-light border" onClick={() => setEditing(null)}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const result = await updateWidgetAction(editing.id, edit);
                  setBusy(false);
                  toast(result.ok ? "success" : "error", result.message);
                  if (result.ok) {
                    setEditing(null);
                    setLive((map) => {
                      const next = { ...map };
                      delete next[editing.id];
                      return next;
                    });
                    router.refresh();
                  }
                }}
              >
                {busy ? <span className="spinner-border spinner-border-sm me-1" aria-hidden="true" /> : null}
                Update
              </button>
            </>
          }
        >
          <div>
            <label htmlFor="edit-title" className="form-label small fw-semibold">
              Title
            </label>
            <input id="edit-title" className="form-control" maxLength={80} value={edit.title} onChange={(event) => setEdit({ ...edit, title: event.target.value })} />
          </div>
          <div>
            <label htmlFor="edit-prompt" className="form-label small fw-semibold">
              Prompt Details
            </label>
            <textarea id="edit-prompt" className="form-control" rows={2} maxLength={1000} value={edit.prompt} disabled={!aiOn} onChange={(event) => setEdit({ ...edit, prompt: event.target.value })} />
            <div className="form-text">Changing the question asks the AI again.</div>
          </div>
          <div className="row g-2">
            <div className="col-6">
              <label htmlFor="edit-chart" className="form-label small fw-semibold">
                Select Type
              </label>
              <select id="edit-chart" className="form-select" value={edit.chart} onChange={(event) => setEdit({ ...edit, chart: event.target.value })}>
                {CHART_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="col-6">
              <label htmlFor="edit-width" className="form-label small fw-semibold">
                Select Columns
              </label>
              <select id="edit-width" className="form-select" value={edit.width} onChange={(event) => setEdit({ ...edit, width: Number(event.target.value) })}>
                {WIDTH_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </Modal>
      ) : null}
    </>
  );
}
