import type { Metadata } from "next";
import { BrandScreen } from "../../screen";

export const metadata: Metadata = { title: "Edit Brand" };

export default async function EditBrandPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <BrandScreen id={(await params).id} searchParams={searchParams} />;
}
