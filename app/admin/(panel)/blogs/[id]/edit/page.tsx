import type { Metadata } from "next";
import { BlogScreen } from "../../blog-screen";

export const metadata: Metadata = { title: "Edit Blog" };

export default async function EditBlogPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <BlogScreen id={(await params).id} searchParams={searchParams} />;
}
