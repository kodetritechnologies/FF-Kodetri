import type { Metadata } from "next";
import { CurrencyScreen } from "../../screen";

export const metadata: Metadata = { title: "Edit Currency" };

export default async function EditCurrencyPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <CurrencyScreen id={(await params).id} searchParams={searchParams} />;
}
