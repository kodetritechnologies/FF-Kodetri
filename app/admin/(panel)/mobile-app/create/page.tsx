import type { Metadata } from "next";
import { requirePermission } from "@/lib/auth/current";
import { APP_SCREENS } from "@/lib/mobile-app/widgets";
import { editorData } from "../editor-data";
import { ScreenEditor } from "../screen-editor";

export const metadata: Metadata = { title: "Create Mobile App Screen" };
export const dynamic = "force-dynamic";

export default async function CreateScreenPage({ searchParams }: { searchParams: Promise<{ slug?: string }> }) {
  const admin = await requirePermission("MobileApp", "create");
  const [data, query] = await Promise.all([editorData(admin), searchParams]);
  const wanted = APP_SCREENS.find((screen) => screen.slug === query.slug);
  return <ScreenEditor data={data} screen={{ id: "", name: wanted?.title ?? "", slug: wanted?.slug ?? "", sections: [] }} />;
}
