import type { Metadata } from "next";
import { BlogScreen } from "../blog-screen";

export const metadata: Metadata = { title: "Create Blog" };

export default function CreateBlogPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <BlogScreen searchParams={searchParams} />;
}
