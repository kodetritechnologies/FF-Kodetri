import type { Metadata } from "next";
import { ProductList } from "./product-list";

export const metadata: Metadata = { title: "Products" };
export const dynamic = "force-dynamic";

export default function ProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <ProductList searchParams={searchParams} />;
}
