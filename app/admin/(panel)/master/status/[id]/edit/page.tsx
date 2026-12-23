import type { Metadata } from "next";
import { StatusScreen } from "../../screen";

export const metadata: Metadata = { title: "Edit Status" };

export default async function EditStatusPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <StatusScreen id={(await params).id} searchParams={searchParams} />;
}
