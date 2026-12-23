"use server";

import { getCurrentAdmin } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { can } from "@/lib/permissions";
import { isStore } from "@/lib/store/site";
import { Blog } from "@/models/Blog";
import { Customer } from "@/models/Customer";
import { Faq } from "@/models/Faq";
import { Page } from "@/models/Page";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";

export interface SearchHit {
  label: string;
  href: string;
  /** What kind of record it is, shown next to the label: "Page", "Blog", "FAQ", "Product", "Customer". */
  kind: string;
}

/**
 * Header search: pages, blogs, FAQs, products (title or SKU) and customers (name, email or
 * phone) that match, limited to what the admin may open.
 */
export async function searchContentAction(term: string): Promise<SearchHit[]> {
  const admin = await getCurrentAdmin();
  const text = String(term ?? "").trim().slice(0, 60);
  if (!admin || text.length < 2) return [];

  const match = { $regex: text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
  await connectDb();
  const store = await isStore();
  const words = text.split(/\s+/).filter(Boolean).slice(0, 3).map((word) => ({ $regex: word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" }));
  const [pages, blogs, faqs, products, skuProducts, customers] = await Promise.all([
    can(admin.access, "Page", "update") ? Page.find({ name: match, deleted_at: null }).select("name").limit(5).lean() : [],
    can(admin.access, "Blog", "update") ? Blog.find({ name: match, deleted_at: null }).select("name").limit(5).lean() : [],
    can(admin.access, "Faq", "update") ? Faq.find({ title: match, deleted_at: null }).select("title").limit(5).lean() : [],
    store && can(admin.access, "Product", "update") ? Product.find({ name: match, deleted_at: null }).select("name").limit(5).lean() : [],
    store && can(admin.access, "Product", "update") ? ProductVariant.find({ sku: match }).select("product sku").limit(5).lean() : [],
    store && can(admin.access, "Customer", "view")
      ? Customer.find({ deleted_at: null, $or: [{ email: match }, { phone: match }, { $and: words.map((word) => ({ name: word })) }] })
          .select("name email")
          .limit(5)
          .lean()
      : [],
  ]);
  const productIds = new Set(products.map((row) => String(row._id)));
  const bySku = skuProducts.length ? await Product.find({ _id: { $in: skuProducts.map((row) => row.product).filter((id) => !productIds.has(String(id))) }, deleted_at: null }).select("name").lean() : [];

  return [
    ...pages.map((row) => ({ label: row.name, href: `/admin/pages/${String(row._id)}/edit`, kind: "Page" })),
    ...blogs.map((row) => ({ label: row.name, href: `/admin/blogs/${String(row._id)}/edit`, kind: "Blog" })),
    ...faqs.map((row) => ({ label: row.title, href: `/admin/faq/${String(row._id)}/edit`, kind: "FAQ" })),
    ...[...products, ...bySku].slice(0, 5).map((row) => ({ label: row.name, href: `/admin/products/${String(row._id)}/edit`, kind: "Product" })),
    ...customers.map((row) => ({ label: `${row.name || row.email}${row.email && row.name ? ` (${row.email})` : ""}`, href: `/admin/customers/${String(row._id)}`, kind: "Customer" })),
  ];
}
