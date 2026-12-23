import type { Metadata } from "next";
import { CurrencyScreen } from "./screen";

export const metadata: Metadata = { title: "Currency" };

export default function CurrencyPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <CurrencyScreen searchParams={searchParams} />;
}
