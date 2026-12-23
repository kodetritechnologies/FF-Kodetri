import "server-only";
import { activeCredential, mailConfig } from "@/lib/credentials";
import { getEnv } from "@/lib/config/env";
import { connectDb } from "@/lib/db";
import { getSite } from "@/lib/site";
import { Form } from "@/models/Form";
import { FormSubmission } from "@/models/FormSubmission";
import { Inquiry } from "@/models/Inquiry";

/** What the campaign editor offers: forms with their submission counts, and which channels are set up. */
export async function campaignEditorData() {
  await connectDb();
  const [forms, totals, inquiryCount, smtp, twilio, whatsapp, site] = await Promise.all([
    Form.find({ deleted_at: null }).select("name").sort({ name: 1 }).lean(),
    FormSubmission.aggregate<{ _id: unknown; count: number }>([{ $group: { _id: "$form", count: { $sum: 1 } } }]),
    Inquiry.countDocuments({ deleted_at: null }),
    mailConfig(getEnv()),
    activeCredential("twilio").catch(() => null),
    activeCredential("whatsapp").catch(() => null),
    getSite(),
  ]);
  return {
    forms: forms.map((form) => ({ id: String(form._id), name: form.name, count: totals.find((row) => String(row._id) === String(form._id))?.count ?? 0 })),
    inquiryCount,
    ready: { email: Boolean(smtp.host && smtp.fromAddress), sms: Boolean(twilio), whatsapp: Boolean(whatsapp) },
    timezone: site?.timezone ?? "UTC",
  };
}
