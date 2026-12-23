import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { getSiteUrl } from "@/lib/site";
import { FaqForm } from "../faq-form";

export const metadata: Metadata = { title: "Create FAQ" };

const MENU = [
  { href: "/admin/faq/create", label: "Create FAQ", icon: "pencil" },
  { href: "/admin/faq", label: "All FAQs", icon: "list" },
  { href: "/admin/faq/trash", label: "Trash", icon: "trash" },
];

export default async function CreateFaqPage() {
  await requirePermission("Faq", "create");
  const siteUrl = await getSiteUrl();
  return (
    <>
      <ModuleBar label="Create FAQ" items={MENU} />
      <FaqForm siteUrl={siteUrl} />
    </>
  );
}
