import type { Metadata } from "next";
import { ProductList } from "../product-list";

export const metadata: Metadata = { title: "Trash Products" };
export const dynamic = "force-dynamic";

export default function TrashProductsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <ProductList searchParams={searchParams} trash />;
}
