"use client";

import { useState } from "react";
import Swal from "sweetalert2";
import { FilePickerModal } from "@/components/admin/image-field";
import { saveSocialLinksAction } from "../actions";

interface Link {
  name: string;
  link: string;
  icon: string;
}

const MAX_ICON_BYTES = 10 * 1024;

export function SocialLinksForm({
  initial,
  readOnly,
  access,
}: {
  initial: Link[];
  readOnly: boolean;
  access: { canUpload: boolean; canDelete: boolean; siteUrl: string };
}) {
  const [links, setLinks] = useState<Link[]>(initial);
  const [icon, setIcon] = useState("");
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);

  function addToList() {
    if (!icon || !link.trim() || !name.trim()) {
      void Swal.fire({
        text: "Please provide an icon, a link, and a name.",
        icon: "warning",
        allowOutsideClick: false,
      });
      return;
    }
    setLinks((current) => [...current, { icon, name: name.trim(), link: link.trim() }]);
    setIcon("");
    setName("");
    setLink("");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (links.length === 0) {
      const answer = await Swal.fire({
        title: "Are you sure?",
        text: "You are about to remove all social links.",
        icon: "warning",
        showCancelButton: true,
        confirmButtonText: "Yes, remove all",
        cancelButtonText: "No",
        reverseButtons: true,
      });
      if (!answer.isConfirmed) {
        setLinks(initial);
        return;
      }
    }
    setSaving(true);
    const result = await saveSocialLinksAction(links).catch(() => ({
      ok: false,
      message: "The server could not be reached. Try again.",
    }));
    setSaving(false);
    if (result.ok) void Swal.fire({ title: "Icons Updated!", icon: "success" });
    else void Swal.fire({ text: result.message || "An error occurred.", icon: "error" });
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="card">
        <div className="card-header card-header-dark">
          <h6 className="mb-0">Social Media Links</h6>
        </div>
        <div className="card-body">
          {!readOnly ? (
            <div className="row g-2 align-items-start mb-3">
              <div className="col-lg-3">
                <div className="d-flex align-items-center gap-2">
                  {icon ? (
                    <div className="picker-thumb">
                      {/* eslint-disable-next-line @next/next/no-img-element -- media library file */}
                      <img src={icon} alt="" style={{ width: 38, height: 38 }} />
                      <button
                        type="button"
                        className="picker-remove"
                        aria-label="Remove icon"
                        onClick={() => setIcon("")}
                      >
                        &times;
                      </button>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    className="btn btn-outline-secondary flex-grow-1"
                    onClick={() => setPicking(true)}
                  >
                    <i className="bi bi-image me-1" aria-hidden="true" />{" "}
                    {icon ? "Change icon" : "Choose icon"}
                  </button>
                </div>
                <div className="social-help">Only image files allowed. Max Size 10KB.</div>
              </div>
              <div className="col-lg-4">
                <input
                  type="text"
                  className="form-control"
                  placeholder="Enter Name"
                  aria-label="Name"
                  maxLength={60}
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                />
              </div>
              <div className="col-lg-4">
                <input
                  type="text"
                  className="form-control"
                  placeholder="Enter link"
                  aria-label="Link"
                  maxLength={500}
                  value={link}
                  onChange={(event) => setLink(event.target.value)}
                />
              </div>
              <div className="col-lg-1">
                <button
                  type="button"
                  className="btn btn-warning w-100"
                  aria-label="Add to list"
                  title="Add to list"
                  onClick={addToList}
                >
                  <i className="bi bi-plus-lg" aria-hidden="true" />
                </button>
              </div>
            </div>
          ) : null}

          <div className="d-flex flex-column gap-2">
            {links.length === 0 ? (
              <p className="text-body-secondary mb-0">No social links yet.</p>
            ) : null}
            {links.map((item, index) => (
              <div key={`${item.link}-${index}`} className="social-link-item">
                <span className="social-link-icon">
                  {/* eslint-disable-next-line @next/next/no-img-element -- media library file */}
                  <img src={item.icon} alt="" width={40} height={40} />
                </span>
                <div className="flex-grow-1 min-w-0">
                  <div className="fw-semibold">{item.name}</div>
                  <small className="text-body-secondary text-break">{item.link}</small>
                </div>
                {!readOnly ? (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    aria-label={`Remove ${item.name}`}
                    onClick={() =>
                      setLinks((current) => current.filter((_, position) => position !== index))
                    }
                  >
                    <i className="bi bi-trash" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
        {!readOnly ? (
          <div className="card-footer bg-white">
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
              ) : null}
              Submit All
            </button>
          </div>
        ) : null}
      </div>

      {picking ? (
        <FilePickerModal
          multiple={false}
          imagesOnly
          access={access}
          onClose={() => setPicking(false)}
          onPick={(files) => {
            setPicking(false);
            const file = files[0];
            if (!file) return;
            if (!file.mime.startsWith("image/")) {
              void Swal.fire({ text: "Only image files are allowed.", icon: "error" });
              return;
            }
            if (file.size > MAX_ICON_BYTES) {
              void Swal.fire({ text: "File must be less than 10KB.", icon: "error" });
              return;
            }
            setIcon(file.url);
          }}
        />
      ) : null}
    </form>
  );
}
