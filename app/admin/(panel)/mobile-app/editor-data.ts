import "server-only";
import { existsSync } from "fs";
import path from "path";
import { connectDb } from "@/lib/db";
import type { CurrentAdmin } from "@/lib/auth/current";
import { getMobileSettings } from "@/lib/mobile-app/settings";
import { resolveMobileDataDir } from "@/lib/mobile-app/toolchain";
import { can } from "@/lib/permissions";
import { getWebsiteBaseUrl } from "@/lib/tenant/context";
import { isStore } from "@/lib/store/site";
import { Category } from "@/models/Category";
import { Faq } from "@/models/Faq";
import { Form } from "@/models/Form";
import { MobileAppPage } from "@/models/MobileAppPage";
import { ModuleDef } from "@/models/ModuleDef";
import { Product } from "@/models/Product";
import { Slider } from "@/models/Slider";

export type Option = { value: string; label: string };

/** Everything the screen editor's pickers need, read once when the editor opens. */
export async function editorData(admin: CurrentAdmin) {
  await connectDb();
  const store = await isStore();
  const [settings, screens, sliders, productCategories, blogCategories, products, faqs, forms, modules] = await Promise.all([
    getMobileSettings(),
    MobileAppPage.find({ deleted_at: null }).select("name slug").sort({ name: 1 }).lean(),
    Slider.find({ deleted_at: null }).select("name slug").sort({ name: 1 }).lean(),
    store ? Category.find({ type: "product" }).select("name slug parent").sort({ name: 1 }).lean() : [],
    Category.find({ type: "blog" }).select("name slug").sort({ name: 1 }).lean(),
    store ? Product.find({ deleted_at: null, status: "published" }).select("name slug").sort({ name: 1 }).limit(10).lean() : [],
    Faq.find({ deleted_at: null }).select("title slug").sort({ title: 1 }).lean(),
    Form.find({ deleted_at: null }).select("name slug").sort({ name: 1 }).lean(),
    ModuleDef.find({ deleted_at: null }).select("name slug type").sort({ name: 1 }).lean(),
  ]);
  const byId = new Map(productCategories.map((row) => [String(row._id), row.name]));
  const base = await getWebsiteBaseUrl();
  const previewReady = existsSync(path.join(await resolveMobileDataDir("web"), "index.html"));
  return {
    store,
    colors: settings.colors,
    previewReady,
    screens: screens.map((row) => ({ id: String(row._id), name: row.name, slug: row.slug })),
    options: {
      sliders: sliders.map((row) => ({ value: row.slug, label: row.name })),
      productCategories: productCategories.map((row) => ({ value: row.slug, label: row.parent ? `${byId.get(String(row.parent)) ?? ""} › ${row.name}` : row.name })),
      parentCategories: productCategories.filter((row) => !row.parent).map((row) => ({ value: row.slug, label: row.name })),
      blogCategories: blogCategories.map((row) => ({ value: row.slug, label: row.name })),
      products: products.map((row) => ({ value: row.slug, label: row.name })),
      faqs: faqs.map((row) => ({ value: row.slug, label: row.title || "Untitled FAQ" })),
      forms: forms.map((row) => ({ value: row.slug, label: row.name || "Untitled Form" })),
      modules: modules.map((row) => ({ value: row.slug, label: `${row.type === "single_page" ? "▣" : "▤"} ${row.name}` })),
    },
    fileAccess: { canUpload: can(admin.access, "File", "create"), canDelete: can(admin.access, "File", "delete"), siteUrl: base },
    canSave: can(admin.access, "MobileApp", "update") || can(admin.access, "MobileApp", "create"),
  };
}

export type EditorData = Awaited<ReturnType<typeof editorData>>;
