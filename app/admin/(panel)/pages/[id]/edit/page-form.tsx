"use client";

import Link from "next/link";
import { useState } from "react";
import { CancelButton } from "@/components/admin/cancel-button";
import {
  FieldNote,
  FormMessage,
  SubmitButton,
  keptChecked,
  keptValue,
  useFormAction,
} from "@/components/admin/form";
import { CustomFieldCards } from "@/components/admin/custom-field-cards";
import { GridEditor } from "@/components/admin/grid-editor/grid-editor";
import type { CustomFieldGroupView } from "@/lib/custom-fields/types";
import { FeaturedImage } from "@/components/cms/featured-image";
import { SeoFields } from "@/components/cms/seo-fields";
import { SlugField } from "@/components/cms/slug-field";
import { updatePageAction } from "../../actions";

export interface PageFormValues {
  id: string;
  name: string;
  slug: string;
  content: string;
  metaTitle: string;
  metaKeywords: string;
  metaDescription: string;
  focusKeyword: string;
  robots: string;
  canonical: string;
  schema: string;
  publishedAt: string;
  template: string;
  status: string;
  isHomepage: boolean;
  /** Designed in the visual editor. */
  builder: boolean;
  featuredImage: { id: string; url: string } | null;
}

export function PageForm({
  values,
  statuses,
  siteName,
  siteUrl,
  revisions,
  today,
  fileAccess,
  ckeditorLicense,
  customFields = [],
}: {
  values: PageFormValues;
  statuses: Array<{ id: string; name: string }>;
  siteName: string;
  siteUrl: string;
  revisions: number;
  /** "YYYY-MM-DD"; earlier publish dates cannot be picked. */
  today: string;
  fileAccess: { canUpload: boolean; canDelete: boolean; siteUrl: string };
  /** CKEditor 5 licence key (CKEDITOR_LICENSE_KEY). */
  ckeditorLicense: string;
  /** Custom Field groups for pages, with this page's values. */
  customFields?: CustomFieldGroupView[];
}) {
  const [state, action, fieldsKey] = useFormAction(updatePageAction);
  const errors = state.fieldErrors ?? {};
  // After a failed save the fields are re-created with what was typed.
  const kept = (name: string, saved: string) => keptValue(state, name, saved);
  // Pages designed in the visual editor open with it; other pages open in the grid editor.
  const [grid, setGrid] = useState(!values.builder);

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      <input type="hidden" name="id" value={values.id} />
      <div key={fieldsKey} className="row g-3">
        <div className="col-md-8">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Edit Page Details</div>
            <div className="card-body u-stack">
              <div>
                <label htmlFor="name" className="form-label">
                  Page Title <span className="text-danger">*</span>
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  className={`form-control ${errors.name ? "is-invalid" : ""}`}
                  placeholder="Enter page title"
                  maxLength={200}
                  defaultValue={kept("name", values.name)}
                />
                <FieldNote state={state} name="name" />
                <a
                  href={`${siteUrl}/${values.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="small d-inline-block mt-1"
                >
                  {siteUrl}/{values.slug}{" "}
                  <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                </a>
              </div>
              <div>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <label className="form-label mb-0" htmlFor="contentEditWithGrid">
                    Content
                  </label>
                  <div className="form-check form-switch mb-0">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      role="switch"
                      id="contentEditWithGrid"
                      checked={grid}
                      onChange={(event) => setGrid(event.target.checked)}
                    />
                    <label className="form-check-label" htmlFor="contentEditWithGrid">
                      Edit with Grid Editor
                    </label>
                  </div>
                </div>
                <input type="hidden" name="editor_mode" value={grid ? "grid" : "visual"} />
                {grid ? (
                  <>
                    {values.builder ? (
                      <div className="alert alert-warning small py-2">
                        This page is designed in the Visual Editor. If you save from the grid
                        editor, the website shows the grid content instead. The visual design is
                        kept.
                      </div>
                    ) : null}
                    <GridEditor
                      name="content"
                      defaultValue={kept("content", values.content)}
                      licenseKey={ckeditorLicense}
                      fileAccess={fileAccess}
                    />
                  </>
                ) : (
                  <>
                    <input type="hidden" name="content" value={values.content} />
                    <Link href={`/admin/builder/${values.id}`} className="vb-launch">
                      <i className="bi bi-magic" aria-hidden="true" />
                      <span>
                        <span className="d-block fw-semibold">Visual Editor</span>
                        <span className="d-block small text-body-secondary">
                          {values.builder
                            ? "This page is designed with the drag-and-drop builder."
                            : "Design your page visually with drag-and-drop builder."}
                        </span>
                      </span>
                      <span className="btn btn-primary btn-sm ms-auto">
                        Edit With Visual Editor
                      </span>
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">SEO Meta Details</div>
            <div className="card-body">
              <SeoFields
                siteName={siteName}
                siteUrl={siteUrl}
                errors={errors}
                defaults={{
                  metaTitle: kept("meta_title", values.metaTitle),
                  metaKeywords: kept("meta_keywords", values.metaKeywords),
                  metaDescription: kept("meta_description", values.metaDescription),
                  focusKeyword: kept("focus_keyword", values.focusKeyword),
                  robots: kept("robots_meta", values.robots),
                  canonical: kept("canonical_url", values.canonical),
                  schema: kept("schema_markup", values.schema),
                }}
              />
            </div>
          </div>

          <CustomFieldCards groups={customFields} state={state} fileAccess={fileAccess} />
        </div>

        <div className="col-md-4">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Publish Settings</div>
            <div className="card-body u-stack">
              <div>
                <label htmlFor="published_at" className="form-label">
                  Publish Date:
                </label>
                <input
                  id="published_at"
                  name="published_at"
                  type="date"
                  className={`form-control ${errors.published_at ? "is-invalid" : ""}`}
                  // A date already saved in the past stays selectable.
                  min={
                    values.publishedAt && values.publishedAt < today ? values.publishedAt : today
                  }
                  defaultValue={kept("published_at", values.publishedAt)}
                />
                <FieldNote
                  state={state}
                  name="published_at"
                  hint="Leave empty to make the page public right away."
                />
              </div>
              <div>
                <label htmlFor="template" className="form-label">
                  Template:
                </label>
                <select
                  id="template"
                  name="template"
                  className="form-select"
                  defaultValue={kept("template", values.template)}
                >
                  <option value="default">Default Template</option>
                </select>
              </div>
              <div>
                <label htmlFor="status" className="form-label">
                  Status:
                </label>
                <select
                  id="status"
                  name="status"
                  className={`form-select ${errors.status ? "is-invalid" : ""}`}
                  defaultValue={kept("status", values.status)}
                >
                  {statuses.map((status) => (
                    <option key={status.id} value={status.id}>
                      {status.name}
                    </option>
                  ))}
                </select>
                <FieldNote state={state} name="status" />
              </div>
              <div className="form-check">
                <input
                  type="checkbox"
                  className="form-check-input"
                  id="is_homepage"
                  name="is_homepage"
                  defaultChecked={keptChecked(state, "is_homepage", values.isHomepage)}
                />
                <label className="form-check-label" htmlFor="is_homepage">
                  Use as homepage
                </label>
                <div className="form-text mt-0">
                  Shown at the site&apos;s main address. Only one page can be the homepage.
                </div>
              </div>
            </div>
            <div className="card-footer bg-white d-flex flex-wrap align-items-center gap-2">
              <SubmitButton size="sm">Update</SubmitButton>
              <CancelButton href="/admin/pages" />
              <Link
                href={`/admin/pages/timeline/${values.id}`}
                className="btn btn-warning btn-sm ms-auto"
              >
                <i className="bi bi-clock-history me-1" aria-hidden="true" /> Revisions {revisions}
              </Link>
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">URL Slug</div>
            <div className="card-body">
              <SlugField
                defaultValue={kept("slug", values.slug)}
                error={errors.slug}
                siteUrl={siteUrl}
                followTitle={false}
                allowPath
                placeholder="page-url-slug"
                hint="Leave empty to auto-generate from title"
              />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Featured Image</div>
            <div className="card-body">
              <FeaturedImage initial={values.featuredImage} access={fileAccess} />
              <FieldNote state={state} name="featured_image" />
            </div>
          </div>
        </div>
      </div>
    </form>
  );
}
