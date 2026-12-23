import type { Metadata } from "next";
import { BrandScreen } from "./screen";

export const metadata: Metadata = { title: "Brands" };

export default function BrandsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <BrandScreen searchParams={searchParams} />;
}
