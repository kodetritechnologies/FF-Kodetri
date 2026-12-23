import type { Metadata } from "next";
import { TagsScreen } from "./screen";

export const metadata: Metadata = { title: "Tags" };

export default function TagsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <TagsScreen searchParams={searchParams} />;
}
