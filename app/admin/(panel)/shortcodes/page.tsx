import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { SHORTCODES } from "@/lib/shortcodes-catalog";
import { CustomField } from "@/models/CustomField";
import { Faq } from "@/models/Faq";
import { Form } from "@/models/Form";
import { ModuleDef } from "@/models/ModuleDef";
import { Slider } from "@/models/Slider";
import { ShortcodeCards } from "./shortcode-cards";

export const metadata: Metadata = { title: "Shortcodes" };
export const dynamic = "force-dynamic";

export default async function ShortcodesPage() {
  await requirePermission("Page", "view");
  await connectDb();
  const [sliders, faqs, forms, modules, groups] = await Promise.all([
    Slider.find({ deleted_at: null }).select("name slug").sort({ name: 1 }).lean(),
    Faq.find({ deleted_at: null }).select("title slug").sort({ title: 1 }).lean(),
    Form.find({ deleted_at: null }).select("name slug").sort({ name: 1 }).lean(),
    ModuleDef.find({ deleted_at: null, public_page: true }).select("name slug").sort({ name: 1 }).lean(),
    CustomField.find({ deleted_at: null }).select("name module fields").sort({ name: 1 }).lean(),
  ]);
  const items = {
    sliders: sliders.map((row) => ({ label: row.name, code: `[slider slug="${row.slug}"]` })),
    faqs: faqs.map((row) => ({ label: row.title, code: `[faq slug="${row.slug}"]` })),
    forms: forms.map((row) => ({ label: row.name, code: `[forms slug="${row.slug}"]` })),
    modules: modules.map((row) => ({ label: row.name, code: `[module slug="${row.slug}"]` })),
    customFields: groups.flatMap((group) =>
      (Array.isArray(group.fields) ? (group.fields as Array<{ name?: string; label?: string }>) : [])
        .filter((field) => field.name)
        .map((field) => ({
          label: `${field.label || field.name} (${group.name}, ${group.module === "blog" ? "Blog" : group.module === "products" ? "Products" : "Pages"})`,
          code: `[custom-field name="${field.name}"]`,
        })),
    ),
  };
  return <ShortcodeCards shortcodes={SHORTCODES} items={items} />;
}
