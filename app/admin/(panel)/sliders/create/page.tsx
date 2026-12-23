import type { Metadata } from "next";
import { ModuleBar } from "@/components/admin/module-bar";
import { requirePermission } from "@/lib/auth/current";
import { SLIDER_MENU } from "@/lib/cms/slider";
import { SliderForm } from "../slider-form";

export const metadata: Metadata = { title: "Create Slider" };

export default async function CreateSliderPage() {
  await requirePermission("Slider", "create");
  return (
    <>
      <ModuleBar label="Create Slider" items={SLIDER_MENU} />
      <SliderForm />
    </>
  );
}
