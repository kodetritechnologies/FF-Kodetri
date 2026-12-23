import type { Metadata } from "next";
import { UnitScreen } from "../../screen";

export const metadata: Metadata = { title: "Edit Unit" };

export default async function EditUnitPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <UnitScreen id={(await params).id} searchParams={searchParams} />;
}
