import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePermission } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { screenContent } from "@/lib/mobile-app/screens";
import { MobileAppPage } from "@/models/MobileAppPage";
import { editorData } from "../../editor-data";
import { ScreenEditor } from "../../screen-editor";

export const metadata: Metadata = { title: "Edit Mobile App Screen" };
export const dynamic = "force-dynamic";

export default async function EditScreenPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePermission("MobileApp", "view");
  const id = (await params).id;
  await connectDb();
  const row = /^[0-9a-f]{24}$/.test(id) ? await MobileAppPage.findOne({ _id: id, deleted_at: null }).lean() : null;
  if (!row) redirect("/admin/mobile-app?error=not_found");
  const [data, content] = await Promise.all([editorData(admin), screenContent(row.content)]);
  return <ScreenEditor data={data} screen={{ id, name: row.name, slug: row.slug, sections: content.sections }} />;
}
