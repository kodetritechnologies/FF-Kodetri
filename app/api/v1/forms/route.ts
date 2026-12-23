import { preflight, v1 } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { Form } from "@/models/Form";

/** GET /api/v1/forms: the Form Builder forms (name and slug); fields come from /forms/:slug. */
export const GET = v1(async () => {
  await connectDb();
  const rows = await Form.find({ deleted_at: null }).sort({ name: 1 }).select("name slug").lean();
  return ok(rows.map((row) => ({ id: String(row._id), name: row.name, slug: row.slug })));
});

export const OPTIONS = preflight;
