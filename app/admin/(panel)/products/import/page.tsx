import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { requireAdmin } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { PRODUCT_MENU } from "../menu";
import { ProductImporter } from "./product-importer";

export const metadata: Metadata = { title: "Import Products" };
export const dynamic = "force-dynamic";

export default async function ImportProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const admin = await requireAdmin();
  const canCreate = can(admin.access, "Product", "create");
  const canUpdate = can(admin.access, "Product", "update");
  if (!canCreate && !canUpdate) redirect("/admin?denied=1");
  const params = await searchParams;
  const resume = typeof params.id === "string" && /^[0-9a-f]{24}$/.test(params.id) ? params.id : "";
  const format = params.source === "shopify" ? "shopify" : "standalone";
  return (
    <>
      <ModuleBar label="Import Products" items={PRODUCT_MENU.filter((item) => item.icon !== "pencil" || canCreate)} />
      <ProductImporter canCreate={canCreate} canUpdate={canUpdate} resumeId={resume} initialFormat={format} />
    </>
  );
}
