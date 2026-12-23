import "server-only";
import { cache } from "react";
import { connectDb } from "@/lib/db";
import { siteCached } from "@/lib/site/site-cache";
import { safeImage, safeLink } from "@/lib/builder/render-utils";
import { Setting } from "@/models/Setting";

/** Setting keys of the Website Settings modules. */
export const SITE_SETTING_KEYS = {
  footer: "footer-sections",
  social: "social-links",
  customCss: "custom-css",
  popup: "popup",
} as const;

export interface PopupSettings {
  isActive: boolean;
  /** Cleaned HTML. */
  content: string;
  /** Seconds after the page has loaded. */
  duration: number;
  showEveryTime: boolean;
  /** Slug of the page it shows on; "*" for every page. */
  page: string;
  height: number;
  width: number;
  /** Changes on every save, so visitors who closed an older popup see the new one. */
  version: string;
}

export const DEFAULT_POPUP: PopupSettings = {
  isActive: false,
  content: "",
  duration: 0,
  showEveryTime: false,
  page: "",
  height: 400,
  width: 600,
  version: "",
};

export interface FooterSection {
  title: string;
  slug: string;
  /** Cleaned HTML. */
  content: string;
}

export interface SocialLink {
  name: string;
  link: string;
  /** Image address from the media library. */
  icon: string;
}

export const MAX_FOOTER_SECTIONS = 5;
export const MAX_SOCIAL_LINKS = 30;

function read(key: string): Promise<unknown> {
  return siteCached(`setting:${key}`, async () => {
    await connectDb();
    const doc = await Setting.findOne({ key }).lean();
    return doc?.value ?? null;
  });
}

const asText = (value: unknown) => (typeof value === "string" ? value : "");

export const getFooterSections = cache(async (): Promise<FooterSection[]> => {
  const value = await read(SITE_SETTING_KEYS.footer);
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
    .slice(0, MAX_FOOTER_SECTIONS)
    .map((row) => ({
      title: asText(row.title),
      slug: asText(row.slug),
      content: asText(row.content),
    }));
});

export const getSocialLinks = cache(async (): Promise<SocialLink[]> => {
  const value = await read(SITE_SETTING_KEYS.social);
  if (!Array.isArray(value)) return [];
  return value
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row !== null)
    .slice(0, MAX_SOCIAL_LINKS)
    .map((row) => ({ name: asText(row.name), link: safeLink(row.link), icon: safeImage(row.icon) }))
    .filter((row) => row.name && row.link);
});

export const getCustomCss = cache(async (): Promise<string> => {
  const value = await read(SITE_SETTING_KEYS.customCss);
  return value && typeof value === "object" && !Array.isArray(value)
    ? asText((value as Record<string, unknown>).css)
    : "";
});

export const getPopup = cache(async (): Promise<PopupSettings> => {
  const value = await read(SITE_SETTING_KEYS.popup);
  if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULT_POPUP;
  const row = value as Record<string, unknown>;
  const number = (input: unknown, fallback: number, max: number) => {
    const parsed = Number(input);
    return Number.isFinite(parsed) && parsed >= 0 ? Math.min(max, Math.round(parsed)) : fallback;
  };
  return {
    isActive: row.isActive === true,
    content: asText(row.content),
    duration: number(row.duration, 0, 600),
    showEveryTime: row.showEveryTime === true,
    page: asText(row.page),
    height: number(row.height, 400, 2000),
    width: number(row.width, 600, 2000),
    version: asText(row.version),
  };
});

/** CSS that is safe to put inside a <style> tag: it cannot close the tag early. */
export function safeCss(css: string): string {
  return css.replace(/<\/?style/gi, "").replace(/<!--|-->/g, "");
}
