import type { Metadata } from "next";
import { LanguageScreen } from "./screen";

export const metadata: Metadata = { title: "Language" };

export default function LanguagePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <LanguageScreen searchParams={searchParams} />;
}
