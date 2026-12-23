import { preflight, v1 } from "@/lib/api-v1/handler";
import { connectDb } from "@/lib/db";
import { ok } from "@/lib/http/response";
import { siteCached } from "@/lib/site/site-cache";
import { Faq } from "@/models/Faq";

/** GET /api/v1/faqs: every FAQ with its questions and answers. */
export const GET = v1(async () => {
  const faqs = await siteCached("api:faqs", async () => {
    await connectDb();
    const rows = await Faq.find({ deleted_at: null }).sort({ title: 1 }).lean();
    return rows.map((row) => ({ title: row.title, slug: row.slug, items: row.question_answers.map((item) => ({ question: item.ques, answer: item.ans })) }));
  });
  return ok(faqs);
});

export const OPTIONS = preflight;
