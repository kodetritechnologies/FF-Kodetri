import type { Metadata } from "next";
import { UnitScreen } from "./screen";

export const metadata: Metadata = { title: "Unit" };

export default function UnitPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <UnitScreen searchParams={searchParams} />;
}
