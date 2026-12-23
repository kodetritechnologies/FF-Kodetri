import type { CSSProperties } from "react";
import type { BoxStyle, Column, Device, Section } from "./types";

/** #abc, #aabbcc, #aabbccdd or rgb()/rgba(). Anything else is dropped. */
export function safeColor(value: unknown): string {
  const text = String(value ?? "").trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(text)) return text;
  if (/^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)$/.test(text))
    return text;
  return "";
}

/** Relative paths, page anchors, http(s), mailto and tel. Anything else becomes "#". */
export function safeLink(value: unknown): string {
  const text = String(value ?? "").trim();
  if (!text) return "";
  if (/^(\/(?!\/)|#|https?:\/\/|mailto:|tel:)/i.test(text)) return text;
  return "#";
}

/** Images from the media library or a full https address. */
export function safeImage(value: unknown): string {
  const text = String(value ?? "").trim();
  if (/^\/media\/[\w./-]+$/.test(text) && !text.includes("..")) return text;
  if (/^https:\/\/[^\s"'<>]+$/i.test(text)) return text;
  return "";
}

export function safeClassName(value: unknown): string {
  return String(value ?? "")
    .replace(/[^\w\s-]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

const clamp = (value: unknown, min: number, max: number, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

export function boxCss(style: BoxStyle | undefined): CSSProperties {
  if (!style) return {};
  const css: CSSProperties = {};
  if (style.marginTop) css.marginTop = `${clamp(style.marginTop, 0, 10)}rem`;
  if (style.marginBottom) css.marginBottom = `${clamp(style.marginBottom, 0, 10)}rem`;
  if (style.paddingY) {
    css.paddingTop = `${clamp(style.paddingY, 0, 10)}rem`;
    css.paddingBottom = css.paddingTop;
  }
  if (style.paddingX) {
    css.paddingLeft = `${clamp(style.paddingX, 0, 10)}rem`;
    css.paddingRight = css.paddingLeft;
  }
  const background = safeColor(style.background);
  if (background) css.backgroundColor = background;
  const color = safeColor(style.color);
  if (color) css.color = color;
  if (style.radius) css.borderRadius = `${clamp(style.radius, 0, 40)}px`;
  return css;
}

/** Bootstrap display classes that hide an element on the chosen devices (public site). */
export function visibilityClasses(hideOn: Device[] | undefined): string {
  if (!hideOn || hideOn.length === 0) return "";
  const show = (device: Device) => !hideOn.includes(device);
  return [
    show("mobile") ? "d-block" : "d-none",
    show("tablet") ? "d-md-block" : "d-md-none",
    show("desktop") ? "d-lg-block" : "d-lg-none",
  ].join(" ");
}

export function columnClasses(column: Column): string {
  const width = (value: number) => clamp(value, 1, 12, 12);
  return `col-${width(column.width.mobile)} col-md-${width(column.width.tablet)} col-lg-${width(column.width.desktop)}`;
}

export function sectionCss(section: Section): CSSProperties {
  const css = boxCss(section.style);
  const image = safeImage(section.backgroundImage);
  const overlay = clamp(section.overlay, 0, 80) / 100;
  if (image) {
    css.backgroundImage =
      overlay > 0
        ? `linear-gradient(rgba(0,0,0,${overlay}), rgba(0,0,0,${overlay})), url("${image}")`
        : `url("${image}")`;
    css.backgroundSize = "cover";
    css.backgroundPosition = "center";
  }
  if (section.minHeight) css.minHeight = `${clamp(section.minHeight, 0, 1200)}px`;
  return css;
}

const ALIGN_ITEMS: Record<string, string> = {
  start: "flex-start",
  center: "center",
  end: "flex-end",
  stretch: "stretch",
};

export const rowAlign = (value: string) => ALIGN_ITEMS[value] ?? "flex-start";

/** YouTube or Vimeo page address → embeddable player address. */
export function videoEmbed(url: unknown): string {
  const text = String(url ?? "").trim();
  const youtube =
    /(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{6,20})/.exec(text);
  if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube[1]}`;
  const vimeo = /vimeo\.com\/(?:video\/)?(\d{5,12})/.exec(text);
  if (vimeo) return `https://player.vimeo.com/video/${vimeo[1]}`;
  return "";
}

export const textAlign = (value: unknown) =>
  ["left", "center", "right", "justify"].includes(String(value))
    ? (String(value) as "left" | "center" | "right" | "justify")
    : undefined;

export const lines = (value: unknown) =>
  String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
