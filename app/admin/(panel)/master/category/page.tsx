import type { Metadata } from "next";
import { CategoryScreen } from "./screen";

export const metadata: Metadata = { title: "Category" };

export default function CategoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CategoryScreen searchParams={searchParams} />;
}
