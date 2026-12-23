import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { getSiteUrl } from "@/lib/site";
import { Faq } from "@/models/Faq";
import { FaqForm } from "../../faq-form";

export const metadata: Metadata = { title: "Edit FAQ" };

const MENU = [
  { href: "/admin/faq/create", label: "Create FAQ", icon: "pencil" },
  { href: "/admin/faq", label: "All FAQs", icon: "list" },
  { href: "/admin/faq/trash", label: "Trash", icon: "trash" },
];

export default async function EditFaqPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("Faq", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const faq = await Faq.findOne({ _id: id, deleted_at: null }).lean();
  if (!faq) notFound();

  return (
    <>
      <ModuleBar label="Edit FAQ" items={MENU} />
      <Flash params={await searchParams} messages={{ created: `FAQ "${faq.title}" created successfully!`, updated: `FAQ "${faq.title}" updated successfully!` }} />
      <FaqForm
        siteUrl={await getSiteUrl()}
        faq={{ id, title: faq.title, slug: faq.slug, items: faq.question_answers.map((item) => ({ ques: item.ques, ans: item.ans })) }}
      />
    </>
  );
}
