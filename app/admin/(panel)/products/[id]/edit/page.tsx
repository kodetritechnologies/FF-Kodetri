import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { productFormData } from "@/lib/store/product-form-data";
import { PRODUCT_MENU } from "../../menu";
import { ProductForm } from "../../product-form";

export const metadata: Metadata = { title: "Edit Product" };
export const dynamic = "force-dynamic";

export default async function EditProductPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requirePermission("Product", "update");
  const id = (await params).id;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();
  const data = await productFormData(admin.access, id);
  if (!data.values) notFound();
  return (
    <>
      <ModuleBar label="Edit Product" items={PRODUCT_MENU} />
      <Flash params={await searchParams} messages={{ updated: `Product "${data.values.name}" updated successfully!` }} />
      {(await searchParams).warning === "stock" ? <div className="alert alert-warning">Product saved, but the starting stock could not be added.</div> : null}
      <ProductForm {...data} values={data.values} />
    </>
  );
}
