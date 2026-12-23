"use client";

import { ImageField } from "@/components/admin/image-field";

/** Featured image of a page or blog post, chosen from the media library. */
export function FeaturedImage({
  name = "featured_image",
  initial,
  access,
}: {
  name?: string;
  initial: { id: string; url: string } | null;
  access: { canUpload: boolean; canDelete: boolean; siteUrl: string };
}) {
  return <ImageField name={name} initial={initial ? [initial] : []} access={access} />;
}
