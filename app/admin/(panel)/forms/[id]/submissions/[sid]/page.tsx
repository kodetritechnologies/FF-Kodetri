import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/current";
import { fieldKey, fieldLabel, FILE_TYPES } from "@/lib/forms/fields";
import { loadFormForSubmissions } from "@/lib/forms/load";
import type { StoredFile } from "@/lib/forms/uploads";
import { formatDateTime } from "@/lib/format";
import { getSite } from "@/lib/site";
import { FormSubmission } from "@/models/FormSubmission";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Submission Details" };
export const dynamic = "force-dynamic";

const ICONS: Record<string, string> = {
  "application/pdf": "file-earmark-pdf",
  "text/csv": "file-earmark-spreadsheet",
  "application/zip": "file-earmark-zip",
  "video/mp4": "file-earmark-play",
};

export default async function SubmissionPage({
  params,
}: {
  params: Promise<{ id: string; sid: string }>;
}) {
  await requirePermission("FormSubmission", "view");
  const { id, sid } = await params;
  const loaded = await loadFormForSubmissions(id);
  if (!loaded || !/^[0-9a-f]{24}$/.test(sid)) notFound();
  const { form, fields } = loaded;
  const submission = await FormSubmission.findOne({ _id: sid, form: form._id }).lean();
  if (!submission) notFound();
  // Prev is the older submission, Next the newer one, both within this form.
  const [older, newer, site] = await Promise.all([
    FormSubmission.findOne({ form: form._id, created_at: { $lt: submission.created_at } })
      .sort({ created_at: -1 })
      .select("_id")
      .lean(),
    FormSubmission.findOne({ form: form._id, created_at: { $gt: submission.created_at } })
      .sort({ created_at: 1 })
      .select("_id")
      .lean(),
    getSite(),
  ]);
  const values = (submission.values ?? {}) as Record<string, unknown>;
  const base = `/admin/forms/${id}/submissions`;
  const dataFields = fields.filter((field) => !FILE_TYPES.includes(field.type));
  const fileFields = fields.filter((field) => FILE_TYPES.includes(field.type));

  return (
    <div className="submission-detail">
      <div className="page-bar d-print-none">
        <div className="d-flex align-items-center gap-2">
          <Link href={base} className="btn btn-light" aria-label="Back to submissions">
            <i className="bi bi-arrow-left" aria-hidden="true" />
          </Link>
          <div>
            <h3 className="mb-0">{form.name}</h3>
            <div className="text-body-secondary small">Submission Details</div>
          </div>
        </div>
        <div className="d-flex gap-2">
          {older ? (
            <Link href={`${base}/${older._id}`} className="btn btn-outline-secondary">
              <i className="bi bi-chevron-left me-1" aria-hidden="true" />
              Prev
            </Link>
          ) : (
            <button type="button" className="btn btn-outline-secondary" disabled>
              <i className="bi bi-chevron-left me-1" aria-hidden="true" />
              Prev
            </button>
          )}
          {newer ? (
            <Link href={`${base}/${newer._id}`} className="btn btn-outline-secondary">
              Next
              <i className="bi bi-chevron-right ms-1" aria-hidden="true" />
            </Link>
          ) : (
            <button type="button" className="btn btn-outline-secondary" disabled>
              Next
              <i className="bi bi-chevron-right ms-1" aria-hidden="true" />
            </button>
          )}
          <PrintButton />
        </div>
      </div>
      <div className="d-none d-print-block mb-3">
        <h2>{form.name}</h2>
        <div>Submitted {formatDateTime(submission.created_at, site?.timezone)}</div>
      </div>

      <div className="row g-3">
        <div className="col-lg-8">
          <div className="card">
            <div className="card-header card-header-dark fw-semibold">Submitted Data</div>
            <div className="card-body">
              {dataFields.length === 0 ? (
                <p className="text-body-secondary mb-0">No text data was submitted.</p>
              ) : null}
              <dl className="row mb-0">
                {dataFields.map((field) => {
                  const value = values[fieldKey(field)];
                  const text = Array.isArray(value) ? value.join(", ") : String(value ?? "");
                  return (
                    <div
                      key={field.id}
                      className="col-12 d-flex flex-column flex-md-row border-bottom py-2"
                    >
                      <dt className="col-md-4 fw-semibold">{fieldLabel(field)}</dt>
                      <dd className="col-md-8 mb-0 text-break" style={{ whiteSpace: "pre-wrap" }}>
                        {text || "—"}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </div>
        </div>
        <div className="col-lg-4">
          <div className="card mb-3">
            <div className="card-header card-header-dark fw-semibold">Details</div>
            <ul className="list-group list-group-flush small">
              <li className="list-group-item d-flex justify-content-between">
                <span className="text-body-secondary">Form</span>
                <span>{form.name}</span>
              </li>
              <li className="list-group-item d-flex justify-content-between">
                <span className="text-body-secondary">Submitted</span>
                <span>{formatDateTime(submission.created_at, site?.timezone)}</span>
              </li>
              {submission.email ? (
                <li className="list-group-item d-flex justify-content-between">
                  <span className="text-body-secondary">Email</span>
                  <span className="text-break">{submission.email}</span>
                </li>
              ) : null}
              {submission.ip ? (
                <li className="list-group-item d-flex justify-content-between">
                  <span className="text-body-secondary">IP</span>
                  <span>{submission.ip}</span>
                </li>
              ) : null}
            </ul>
          </div>
          {fileFields.length > 0 ? (
            <div className="card">
              <div className="card-header card-header-dark fw-semibold">Submitted Files</div>
              <div className="card-body">
                {fileFields.every(
                  (field) =>
                    !(
                      Array.isArray(values[fieldKey(field)]) &&
                      (values[fieldKey(field)] as unknown[]).length > 0
                    ),
                ) ? (
                  <p className="text-body-secondary mb-0">No files were submitted.</p>
                ) : null}
                {fileFields.map((field) => {
                  const files = (
                    Array.isArray(values[fieldKey(field)]) ? values[fieldKey(field)] : []
                  ) as StoredFile[];
                  if (files.length === 0) return null;
                  return (
                    <div key={field.id} className="mb-3">
                      <div className="fw-semibold small mb-1">{fieldLabel(field)}</div>
                      {files.map((file) => (
                        <div
                          key={file.path}
                          className="d-flex align-items-center gap-2 border rounded p-2 mb-1"
                        >
                          {file.type.startsWith("image/") ? (
                            // eslint-disable-next-line @next/next/no-img-element -- private upload, served by an admin-only route
                            <img
                              src={`/api/admin/form-files/${file.path}`}
                              alt=""
                              width={40}
                              height={40}
                              style={{ objectFit: "cover", borderRadius: 4 }}
                            />
                          ) : (
                            <i
                              className={`bi bi-${ICONS[file.type] ?? "file-earmark"} fs-3`}
                              aria-hidden="true"
                            />
                          )}
                          <span className="small text-break flex-grow-1">{file.name}</span>
                          <a
                            href={`/api/admin/form-files/${file.path}`}
                            target="_blank"
                            rel="noreferrer"
                            className="btn btn-sm btn-outline-primary d-print-none"
                          >
                            View
                          </a>
                          <a
                            href={`/api/admin/form-files/${file.path}?download=1`}
                            className="btn btn-sm btn-outline-secondary d-print-none"
                            aria-label={`Download ${file.name}`}
                          >
                            <i className="bi bi-download" aria-hidden="true" />
                          </a>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
