import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { can } from "@/lib/permissions";
import { isStore } from "@/lib/store/site";
import { Importer } from "./importer";
import { ShopifyDataImporter } from "./shopify-importer";

export const metadata: Metadata = { title: "Data Importer" };

export default async function ImportPage() {
  const admin = await requirePermission("DataTools", "create");
  // Shopify products go through Products → Import Products (store websites only).
  const shopify = (await isStore()) && (can(admin.access, "Product", "create") || can(admin.access, "Product", "update"));
  return (
    <>
      <Importer shopify={shopify} />
      {shopify ? <ShopifyDataImporter /> : null}
    </>
  );
}
