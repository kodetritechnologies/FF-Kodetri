import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { productFormData } from "@/lib/store/product-form-data";
import { PRODUCT_MENU } from "../menu";
import { ProductForm } from "../product-form";

export const metadata: Metadata = { title: "Create Product" };
export const dynamic = "force-dynamic";

export default async function CreateProductPage() {
  const admin = await requirePermission("Product", "create");
  const data = await productFormData(admin.access);
  return (
    <>
      <ModuleBar label="Create Product" items={PRODUCT_MENU} />
      <ProductForm {...data} values={data.values!} />
    </>
  );
}
