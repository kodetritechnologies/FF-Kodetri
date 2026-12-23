import { preflight, v1 } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { fieldKey, type FormRow } from "@/lib/forms/fields";
import { fail, ok } from "@/lib/http/response";
import { Form } from "@/models/Form";

type Ctx = { params: Promise<{ slug: string }> };

/** GET /api/v1/forms/<slug>: the form's rows and fields, to draw it in an app. */
export const GET = v1(async (_request: Request, { params }: Ctx) => {
  const slug = (await params).slug.toLowerCase();
  await connectDb();
  const form = /^[a-z0-9-]{1,120}$/.test(slug) ? await Form.findOne({ slug, deleted_at: null }).lean() : null;
  if (!form) return fail("Form not found.", 404, "not_found");
  const rows = ((form.content as FormRow[]) ?? []).map((row) => ({
    columns: row.columns.map((column) => ({
      width: column.width,
      fields: column.fields.map((field) => ({
        type: field.type,
        // The name to send the answer under when submitting.
        name: fieldKey(field),
        label: field.label,
        placeholder: field.placeholder,
        required: field.required,
        ...(field.options ? { options: field.options.map((option) => ({ label: option.label, value: option.value, ...(field.enable_prices ? { price: option.price ?? "" } : {}) })) } : {}),
        ...(field.rows ? { rows: field.rows } : {}),
        ...(field.min || field.max || field.step ? { min: field.min ?? "", max: field.max ?? "", step: field.step ?? "" } : {}),
        ...(field.accept !== undefined ? { accept: field.accept, multiple: field.multiple === true } : {}),
        ...(field.value !== undefined ? { value: field.value } : {}),
        ...(field.content !== undefined ? { content: field.content, subtype: field.subtype ?? "" } : {}),
        ...(field.currency ? { currency: field.currency } : {}),
      })),
    })),
  }));
  return ok({ name: form.name, slug: form.slug, hide_labels: form.hide_label === true, success_message: form.success_message, rows });
});

export const OPTIONS = preflight;
