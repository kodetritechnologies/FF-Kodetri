"use client";

import Link from "next/link";
import { CancelButton } from "@/components/admin/cancel-button";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { CustomFieldCards } from "@/components/admin/custom-field-cards";
import { RichText } from "@/components/admin/rich-text";
import type { CustomFieldGroupView } from "@/lib/custom-fields/types";
import { CategoryTree, type CategoryNode } from "@/components/cms/category-tree";
import { FeaturedImage } from "@/components/cms/featured-image";
import { SeoFields } from "@/components/cms/seo-fields";
import { SlugField } from "@/components/cms/slug-field";
import { TagPicker, type TagOption } from "@/components/cms/tag-picker";
import { saveBlogAction } from "./actions";

export interface BlogFormValues {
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
  featured: boolean;
  categories: string[];
  tags: TagOption[];
  featuredImage: { id: string; url: string } | null;
}

export function BlogForm({
  values,
  categories,
  tagSuggestions,
  canAddCategory,
  siteName,
  siteUrl,
  revisions,
  today,
  fileAccess,
  customFields = [],
}: {
  values: BlogFormValues;
  categories: CategoryNode[];
  tagSuggestions: TagOption[];
  canAddCategory: boolean;
  siteName: string;
  siteUrl: string;
  revisions: number;
  today: string;
  fileAccess: { canUpload: boolean; canDelete: boolean; siteUrl: string };
  /** Custom Field groups for blogs, with this post's values. */
  customFields?: CustomFieldGroupView[];
}) {
  const [state, action, fieldsKey] = useFormAction(saveBlogAction);
  const errors = state.fieldErrors ?? {};
  const editing = values.id !== "";
  const kept = (name: string, saved: string) => keptValue(state, name, saved);

  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {editing ? <input type="hidden" name="id" value={values.id} /> : null}
      <div key={fieldsKey} className="row g-3">
        <div className="col-lg-8">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Main Details of Blog</div>
            <div className="card-body u-stack">
              <div>
                <label htmlFor="name" className="form-label">
                  Title <span className="text-danger">*</span>
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  className={`form-control ${errors.name ? "is-invalid" : ""}`}
                  placeholder="Enter blog title"
                  maxLength={200}
                  defaultValue={kept("name", values.name)}
                />
                <FieldNote state={state} name="name" />
                {editing ? (
                  <a href={`${siteUrl}/blog/${values.slug}`} target="_blank" rel="noreferrer" className="small d-inline-block mt-1">
                    {siteUrl}/blog/{values.slug} <i className="bi bi-box-arrow-up-right" aria-hidden="true" />
                  </a>
                ) : null}
              </div>
              <div>
                <div className="form-label">
                  Content <span className="text-danger">*</span>
                </div>
                <div className="rich-text">
                  <RichText name="content" defaultValue={kept("content", values.content)} minHeight={350} ariaLabel="Blog content" />
                </div>
                <FieldNote state={state} name="content" />
              </div>
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">SEO Meta Details</div>
            <div className="card-body">
              <SeoFields
                siteName={siteName}
                siteUrl={siteUrl}
                pathPrefix="blog"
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

        <div className="col-lg-4">
          <div className="card mb-3">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Publish Settings</span>
              {editing ? (
                <Link href={`/admin/blogs/timeline/${values.id}`} className="btn btn-warning btn-sm">
                  <i className="bi bi-clock-history me-1" aria-hidden="true" /> Revisions ({revisions})
                </Link>
              ) : null}
            </div>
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
                  min={values.publishedAt && values.publishedAt < today ? values.publishedAt : today}
                  defaultValue={kept("published_at", values.publishedAt)}
                />
                <FieldNote state={state} name="published_at" hint="The post is public from this date. Leave empty to keep it unpublished." />
              </div>
              <div className="form-check">
                <input type="checkbox" className="form-check-input" id="featured" name="featured" defaultChecked={keptChecked(state, "featured", values.featured)} />
                <label className="form-check-label" htmlFor="featured">
                  Featured
                </label>
              </div>
            </div>
            <div className="card-footer bg-white d-flex gap-2">
              <SubmitButton>{editing ? "Update" : "Submit"}</SubmitButton>
              <CancelButton href="/admin/blogs" tone="danger" />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Slug</div>
            <div className="card-body">
              <div className="small text-body-secondary mb-1">URL Friendly Name</div>
              <SlugField defaultValue={kept("slug", values.slug)} error={errors.slug} siteUrl={siteUrl} prefix="blog/" followTitle={!editing} />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Category</div>
            <div className="card-body">
              <CategoryTree initial={categories} selected={values.categories} canAdd={canAddCategory} />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Tags</div>
            <div className="card-body">
              <TagPicker selected={values.tags} suggestions={tagSuggestions} />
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
