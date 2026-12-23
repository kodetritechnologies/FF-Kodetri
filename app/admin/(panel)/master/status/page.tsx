import type { Metadata } from "next";
import { StatusScreen } from "./screen";

export const metadata: Metadata = { title: "Status" };

export default function StatusPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <StatusScreen searchParams={searchParams} />;
}
