import type { Metadata } from "next";
import { TagsScreen } from "../../screen";

export const metadata: Metadata = { title: "Edit Tag" };

export default async function EditTagPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <TagsScreen id={(await params).id} searchParams={searchParams} />;
}
