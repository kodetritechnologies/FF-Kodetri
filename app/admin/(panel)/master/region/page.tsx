import type { Metadata } from "next";
import { RegionScreen } from "./screen";

export const metadata: Metadata = { title: "Region" };

export default function RegionPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <RegionScreen searchParams={searchParams} />;
}
