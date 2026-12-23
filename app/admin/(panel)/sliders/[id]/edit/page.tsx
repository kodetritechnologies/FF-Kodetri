import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ModuleBar } from "@/components/admin/module-bar";
import { Flash } from "@/components/admin/page-header";
import { requirePermission } from "@/lib/auth/current";
import { SLIDER_MENU } from "@/lib/cms/slider";
import { connectDb } from "@/lib/db";
import { mediaUrl } from "@/lib/uploads";
import { File as FileModel } from "@/models/File";
import { Slider } from "@/models/Slider";
import { SliderForm } from "../../slider-form";

export const metadata: Metadata = { title: "Edit Slider" };

export default async function EditSliderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requirePermission("Slider", "update");
  const { id } = await params;
  if (!/^[0-9a-f]{24}$/.test(id)) notFound();

  await connectDb();
  const slider = await Slider.findOne({ _id: id, deleted_at: null }).lean();
  if (!slider) notFound();

  const files = await FileModel.find({ _id: { $in: slider.content.map((slide) => slide.image) } })
    .select("original_name")
    .lean();
  const names = new Map(files.map((file) => [String(file._id), file.original_name]));

  return (
    <>
      <ModuleBar label="Edit Slider" items={SLIDER_MENU} />
      <Flash
        params={await searchParams}
        messages={{ created: `Slider "${slider.name}" created successfully!`, updated: `Slider "${slider.name}" updated successfully!` }}
      />
      <SliderForm
        slider={{
          id,
          name: slider.name,
          view: slider.view,
          slides: slider.content.map((slide) => ({
            image: String(slide.image),
            url: mediaUrl(slide.file_path),
            name: names.get(String(slide.image)) ?? "image",
            size: slide.size,
            heading: slide.heading,
            description: slide.description,
            link: slide.link,
            alt_text: slide.alt_text,
          })),
        }}
      />
    </>
  );
}
