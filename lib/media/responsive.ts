/**
 * Responsive images for uploaded photos: "/media/x.webp?w=640" is the photo 640 pixels wide,
 * in AVIF or WebP as the browser accepts (Settings → Performance decides what the server does).
 * Plain functions, used on the server and in the browser.
 */
export const IMAGE_WIDTHS = [320, 480, 640, 800, 1024, 1280, 1600, 1920] as const;

/** An uploaded photo that can be resized (GIF and SVG are sent as they are). */
export function isResizable(url: string | null | undefined): url is string {
  return typeof url === "string" && /^\/media\/[\w./%-]+\.(webp|avif|jpe?g|png)$/i.test(url);
}

/** "…?w=320 320w, …?w=480 480w, …" for an uploaded photo; undefined for anything else. */
export function srcSetFor(url: string | null | undefined, widths: readonly number[] = IMAGE_WIDTHS): string | undefined {
  if (!isResizable(url)) return undefined;
  return widths.map((width) => `${url}?w=${width} ${width}w`).join(", ");
}

/** Common "sizes" values: how wide the image shows on the page. */
export const SIZES = {
  full: "100vw",
  content: "(max-width: 768px) 100vw, 800px",
  half: "(max-width: 768px) 100vw, 50vw",
  card: "(max-width: 576px) 50vw, (max-width: 992px) 33vw, 25vw",
  thumb: "120px",
} as const;

/**
 * The "sizes" for an image with a width attribute: that width, or null when the image is so
 * small (an icon) that even the smallest copy would be larger than the photo it shows.
 */
export function sizesForWidth(width: string | undefined, fallback: string): string | null {
  const pixels = Number(String(width ?? "").replace(/px$/i, ""));
  if (!width || !Number.isFinite(pixels) || pixels <= 0) return fallback;
  return pixels * 2 < IMAGE_WIDTHS[0] ? null : `${Math.round(pixels)}px`;
}

/** Adds srcset and sizes to one <img> tag of an uploaded photo that has none yet. */
export function responsiveImgTag(tag: string, sizes: string = SIZES.content): string {
  if (/\ssrcset=/i.test(tag)) return tag;
  const src = /\ssrc=(["'])(.*?)\1/i.exec(tag)?.[2]?.replace(/&amp;/g, "&");
  const set = srcSetFor(src);
  if (!set) return tag;
  const fit = sizesForWidth(/\swidth=(["']?)(\d+(?:px)?)\1/i.exec(tag)?.[2], sizes);
  if (fit === null) return tag;
  const extra = ` srcset="${set}"${/\ssizes=/i.test(tag) ? "" : ` sizes="${fit}"`}`;
  return tag.replace(/^<img\b/i, `<img${extra}`);
}
