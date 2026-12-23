import type { Metadata } from "next";
import { RegionScreen } from "../../screen";

export const metadata: Metadata = { title: "Edit Region" };

export default async function EditRegionPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <RegionScreen id={(await params).id} searchParams={searchParams} />;
}
