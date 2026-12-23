"use client";

import Link from "next/link";
import { FieldNote, FormMessage, SubmitButton, keptValue, useFormAction } from "@/components/admin/form";
import { FormCard } from "@/components/admin/master-ui";
import { FeaturedImage } from "@/components/cms/featured-image";
import { saveBrandAction } from "./actions";

export interface BrandRecord {
  id: string;
  name: string;
  slug: string;
  logo: { id: string; url: string } | null;
}

export function BrandForm({ record, fileAccess }: { record: BrandRecord | null; fileAccess: { canUpload: boolean; canDelete: boolean; siteUrl: string } }) {
  const [state, action, fieldsKey] = useFormAction(saveBrandAction);
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} noValidate>
      <FormMessage state={state} />
      {record ? <input type="hidden" name="id" value={record.id} /> : null}
      <FormCard
        title={record ? "Edit Brand" : "Create Brand"}
        footer={
          <>
            <SubmitButton>{record ? "Update" : "Create"}</SubmitButton>
            <Link href="/admin/master/brands" className="btn btn-secondary text-white">
              Cancel
            </Link>
          </>
        }
      >
        <div key={fieldsKey} className="u-stack">
          <div>
            <label htmlFor="name" className="form-label">
              Brand Name <span className="text-danger">*</span>
            </label>
            <input id="name" name="name" className={`form-control ${errors.name ? "is-invalid" : ""}`} placeholder="e.g., Northwind" maxLength={100} defaultValue={keptValue(state, "name", record?.name ?? "")} />
            <FieldNote state={state} name="name" />
          </div>
          <div>
            <label htmlFor="slug" className="form-label">
              Slug
            </label>
            <input id="slug" name="slug" className="form-control" placeholder="Made from the name" maxLength={100} defaultValue={keptValue(state, "slug", record?.slug ?? "")} />
          </div>
          <div>
            <div className="form-label">Brand Logo</div>
            <FeaturedImage initial={record?.logo ?? null} access={fileAccess} />
          </div>
        </div>
      </FormCard>
    </form>
  );
}
