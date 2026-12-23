import type { Metadata } from "next";
import { CategoryScreen } from "../../screen";

export const metadata: Metadata = { title: "Edit Category" };

export default async function EditCategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <CategoryScreen id={(await params).id} searchParams={searchParams} />;
}
