"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { logActivity } from "@/lib/activity";
import { authorize } from "@/lib/auth/current";
import { cacheInvalidateTag } from "@/lib/cache";
import { uniqueSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import type { FormState } from "@/lib/form-state";
import { plainText } from "@/lib/security/sanitize";
import { File as FileModel } from "@/models/File";
import { Slider } from "@/models/Slider";

const slidesSchema = z
  .array(
    z.object({
      image: z.string().regex(/^[0-9a-f]{24}$/),
      heading: z.string().max(200).default(""),
      description: z.string().max(1000).default(""),
      link: z.string().max(500).default(""),
      alt_text: z.string().max(200).default(""),
    }),
  )
  .max(50, "A slider can have at most 50 slides.");

/** Links may point inside the site or to a normal web address; nothing else (no javascript:). */
function safeLink(link: string): string {
  const value = link.trim();
  return /^(\/|#|https?:\/\/|mailto:|tel:)/i.test(value) ? value : "";
}

export async function saveSliderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = String(formData.get("id") ?? "");
  const actor = await authorize("Slider", id ? "update" : "create");
  if (!actor) return { error: "You do not have permission to do this." };

  const name = plainText(String(formData.get("name") ?? "")).slice(0, 200);
  if (!name) return { fieldErrors: { name: "Please enter a slider name." } };

  const view = String(formData.get("view") ?? "");
  if (!["desktop", "mobile", "both"].includes(view)) return { fieldErrors: { view: "Pick where the slider is shown." } };

  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("content") ?? "[]"));
  } catch {
    return { error: "The slides could not be read. Please try again." };
  }
  const parsed = slidesSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (parsed.data.length === 0) return { error: "Please upload at least one image." };

  await connectDb();
  if (id && !/^[0-9a-f]{24}$/.test(id)) return { error: "This slider no longer exists." };
  const existing = id ? await Slider.findOne({ _id: id, deleted_at: null }) : null;
  if (id && !existing) return { error: "This slider no longer exists." };

  // The image path and size come from our own File records, never from the browser.
  const files = await FileModel.find({ _id: { $in: parsed.data.map((slide) => slide.image) } }).lean();
  const byId = new Map(files.map((file) => [String(file._id), file]));
  const content = [];
  for (const [index, slide] of parsed.data.entries()) {
    const file = byId.get(slide.image);
    if (!file) return { error: `Slide ${index + 1} has no image. Remove it and upload the image again.` };
    content.push({
      heading: plainText(slide.heading),
      description: plainText(slide.description),
      link: safeLink(slide.link),
      alt_text: plainText(slide.alt_text),
      order: index,
      image: file._id,
      file_path: file.path,
      size: file.size,
    });
  }

  const doc = existing ?? new Slider();
  doc.name = name;
  doc.view = view as "desktop" | "mobile" | "both";
  // The slug is set once and then kept: renaming a slider must not break pages that embed it.
  if (!existing) doc.slug = await uniqueSlug(Slider, name);
  if (!doc.slug) return { fieldErrors: { name: "Use letters or numbers in the name." } };
  doc.set("content", content);
  await doc.save();

  await logActivity({
    module: "Slider",
    action: existing ? "updated" : "created",
    actorId: actor.id,
    actorName: actor.name,
    targetId: String(doc._id),
    summary: `${existing ? "Updated" : "Created"} slider "${name}" (${content.length} slides)`,
  });
  await cacheInvalidateTag("cms:sliders");
  redirect(`/admin/sliders/${doc._id}/edit?notice=${existing ? "updated" : "created"}`);
}
