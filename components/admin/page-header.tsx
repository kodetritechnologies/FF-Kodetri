import type { ReactNode } from "react";
import { AutoDismissAlert } from "@/components/ui/auto-dismiss-alert";

/** Title row at the top of a page, with optional buttons on the right. */
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-bar">
      <div>
        <h1 className="page-title">{title}</h1>
        {description ? <div className="text-body-secondary small">{description}</div> : null}
      </div>
      {action ? <div className="d-flex flex-wrap align-items-center gap-2">{action}</div> : null}
    </div>
  );
}

/** Shows the result of the previous action, passed along as ?notice= or ?error= codes. */
export function Flash({
  params,
  messages,
}: {
  params: Record<string, string | string[] | undefined>;
  messages: Record<string, string>;
}) {
  const error = typeof params.error === "string" ? messages[params.error] : undefined;
  const notice = typeof params.notice === "string" ? messages[params.notice] : undefined;
  if (!error && !notice) return null;
  return (
    <AutoDismissAlert
      className={`alert ${error ? "alert-danger" : "alert-success"} d-flex align-items-center`}
      role="alert"
      clearUrlParams
      resetKey={`${params.error ?? ""}:${params.notice ?? ""}`}
    >
      <i className={`bi ${error ? "bi-exclamation-triangle" : "bi-check-circle"} me-2`} aria-hidden="true" />
      {error ?? notice}
    </AutoDismissAlert>
  );
}
