import "server-only";
import { connectDb } from "@/lib/db";
import { Form } from "@/models/Form";
import { allFields, SEARCHABLE_TYPES, VALUE_TYPES, type FormField, type FormRow } from "./fields";

/** A form with its answer fields, for the submissions screens and the export. */
export async function loadFormForSubmissions(id: string) {
  if (!/^[0-9a-f]{24}$/.test(id)) return null;
  await connectDb();
  const form = await Form.findById(id).lean();
  if (!form) return null;
  const rows = (form.content as FormRow[]) ?? [];
  const fields: FormField[] = allFields(rows).filter((field) => VALUE_TYPES.includes(field.type));
  // Fields marked Searchable; when none are, every text-like field is searched.
  const marked = fields.filter((field) => field.searchable);
  const searchable = (
    marked.length > 0
      ? marked
      : fields.filter((field) => SEARCHABLE_TYPES.includes(field.type) || field.type === "textarea")
  ).map((field) => `values.${field.name || field.id}`);
  return { form, rows, fields, searchable };
}
