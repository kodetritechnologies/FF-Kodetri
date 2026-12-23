"use server";

import { AiError, aiComplete, brandContext, readJson } from "@/lib/ai";
import { authorize } from "@/lib/auth/current";
import { connectDb } from "@/lib/db";
import { plainText, richText } from "@/lib/security/sanitize";
import { getSite } from "@/lib/site";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { PRODUCT_AI_LENGTHS, PRODUCT_AI_TONES } from "./ai-options";

/** The parts of the product form the assistant can write. */
export type ProductAiPart = "name" | "short" | "long" | "seo" | "tags" | "categories" | "brand";


export interface ProductAiRequest {
  prompt: string;
  parts: ProductAiPart[];
  tone: string;
  length: keyof typeof PRODUCT_AI_LENGTHS;
  language: string;
  /** "write" makes new text from the prompt; "improve" rewrites what the form already holds. */
  mode: "write" | "improve";
  current: { name: string; short: string; long: string; price: string; attributes: string };
}

export interface ProductAiResult {
  name?: string;
  short?: string;
  long?: string;
  seo?: { metaTitle: string; metaKeywords: string; metaDescription: string; focusKeyword: string };
  tags?: string[];
  categories?: Array<{ id: string; name: string }>;
  brand?: { id: string; name: string } | null;
}

type Answer = { ok: true; data: ProductAiResult } | { ok: false; message: string };

const PARTS: ProductAiPart[] = ["name", "short", "long", "seo", "tags", "categories", "brand"];
const clip = (value: unknown, max: number) => plainText(String(value ?? "")).replace(/\s+/g, " ").trim().slice(0, max);
/** The words of an HTML fragment, for the prompt. */
const words = (html: string, max: number) => plainText(String(html ?? "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim().slice(0, max);

/** Product form → ✨ AI Assistant: drafts for the chosen parts of a product. Nothing is saved here. */
export async function generateProductContentAction(input: ProductAiRequest): Promise<Answer> {
  const admin = (await authorize("Product", "create")) ?? (await authorize("Product", "update"));
  if (!admin) return { ok: false, message: "You do not have permission to do this." };
  const parts = (Array.isArray(input?.parts) ? input.parts : []).filter((part) => PARTS.includes(part));
  if (parts.length === 0) return { ok: false, message: "Choose at least one thing for the AI to write." };
  const mode = input.mode === "improve" ? "improve" : "write";
  const current = input.current ?? { name: "", short: "", long: "", price: "", attributes: "" };
  const prompt = String(input.prompt ?? "").trim().slice(0, 3000);
  const known = { name: clip(current.name, 200), short: words(current.short, 2000), long: words(current.long, 6000), price: clip(current.price, 40), attributes: clip(current.attributes, 500) };
  if (mode === "write" && !prompt && !known.name) return { ok: false, message: "Describe the product, or type its title first." };
  if (mode === "improve" && !known.name && !known.short && !known.long) return { ok: false, message: "There is nothing to improve yet. Write a title or a description first." };
  const tone = PRODUCT_AI_TONES.find((item) => item === input.tone) ?? "Professional";
  const length = PRODUCT_AI_LENGTHS[input.length] ?? PRODUCT_AI_LENGTHS.medium;
  const language = clip(input.language, 40) || "English";

  await connectDb();
  const [categories, brands, site] = await Promise.all([
    parts.includes("categories") ? Category.find({ type: "product" }).sort({ name: 1 }).limit(300).select("name").lean() : [],
    parts.includes("brand") ? Brand.find().sort({ name: 1 }).limit(300).select("name").lean() : [],
    getSite().catch(() => null),
  ]);

  const keys = [
    parts.includes("name") ? `"name": "product title, at most 80 characters, no quotes or emojis"` : "",
    parts.includes("short") ? `"short": "1 to 3 sentence summary as HTML (<p>, <strong>, <ul><li>), at most 300 characters of text"` : "",
    parts.includes("long") ? `"long": "the full product description as HTML using <h3>, <p>, <ul><li>, <strong>; ${length}; features, benefits, use and care where they fit"` : "",
    parts.includes("seo") ? `"seo": {"metaTitle": "at most 60 characters", "metaDescription": "150 to 160 characters", "metaKeywords": "5 to 8 keywords separated by commas", "focusKeyword": "one 1 to 4 word phrase"}` : "",
    parts.includes("tags") ? `"tags": ["3 to 8 short tags"]` : "",
    parts.includes("categories") ? `"categories": ["names from the category list only, best 1 to 3"]` : "",
    parts.includes("brand") ? `"brand": "one name from the brand list, or empty when none fits"` : "",
  ].filter(Boolean);

  const facts = [
    known.name ? `Title: ${known.name}` : "",
    known.price ? `Price: ${known.price}${site?.currency?.code ? ` ${site.currency.code}` : ""}` : "",
    known.attributes ? `Options: ${known.attributes}` : "",
    known.short ? `Short description now: ${known.short}` : "",
    known.long ? `Long description now: ${known.long}` : "",
  ].filter(Boolean);

  const system = [
    `You are an expert e-commerce copywriter for an online store. You write product content that sells and ranks well in search.`,
    await brandContext(),
    `Tone: ${tone}. Language: write every text in ${language}.`,
    `Rules: never invent facts that were not given (materials, sizes, certificates, prices, discounts, delivery times); if a fact is unknown, leave it out. No markdown, no emojis, no prices in the text unless given. HTML only with the tags named.`,
    mode === "improve" ? `Task: improve the product content below. Keep its facts, fix grammar, make it clearer and more persuasive.` : `Task: write product content from the admin's description.`,
    parts.includes("categories") ? `Category list: ${categories.map((item) => item.name).join(" | ") || "(none)"}` : "",
    parts.includes("brand") ? `Brand list: ${brands.map((item) => item.name).join(" | ") || "(none)"}` : "",
    `Answer with JSON only, with these keys: {${keys.join(", ")}}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const text = await aiComplete({
      adminId: admin.id,
      system,
      prompt: [facts.length ? `What the form holds now:\n${facts.join("\n")}` : "", prompt ? `Admin's request: ${prompt}` : ""].filter(Boolean).join("\n\n"),
      maxTokens: parts.includes("long") ? 3500 : 1500,
    });
    const raw = readJson<Record<string, unknown>>(text);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new AiError("The AI answer could not be read. Please try again.");
    const data: ProductAiResult = {};
    if (parts.includes("name") && clip(raw.name, 200)) data.name = clip(raw.name, 200);
    if (parts.includes("short")) {
      const html = richText(String(raw.short ?? ""));
      if (words(html, 10)) data.short = html;
    }
    if (parts.includes("long")) {
      const html = richText(String(raw.long ?? ""));
      if (words(html, 10)) data.long = html;
    }
    if (parts.includes("seo") && raw.seo && typeof raw.seo === "object") {
      const seo = raw.seo as Record<string, unknown>;
      data.seo = { metaTitle: clip(seo.metaTitle, 200), metaDescription: clip(seo.metaDescription, 300), metaKeywords: clip(seo.metaKeywords, 200), focusKeyword: clip(seo.focusKeyword, 100) };
    }
    if (parts.includes("tags") && Array.isArray(raw.tags)) {
      const seen = new Set<string>();
      data.tags = raw.tags
        .map((tag) => clip(tag, 60).replace(/^#/, ""))
        .filter((tag) => tag && !seen.has(tag.toLowerCase()) && seen.add(tag.toLowerCase()))
        .slice(0, 10);
    }
    if (parts.includes("categories") && Array.isArray(raw.categories)) {
      // Only categories that already exist: the AI never creates one.
      const byName = new Map(categories.map((item) => [item.name.toLowerCase(), item]));
      const picked = new Map<string, { id: string; name: string }>();
      for (const name of raw.categories.slice(0, 5)) {
        const match = byName.get(clip(name, 200).toLowerCase());
        if (match) picked.set(String(match._id), { id: String(match._id), name: match.name });
      }
      data.categories = [...picked.values()].slice(0, 3);
    }
    if (parts.includes("brand")) {
      const name = clip(raw.brand, 200).toLowerCase();
      const match = name ? brands.find((item) => item.name.toLowerCase() === name) : undefined;
      data.brand = match ? { id: String(match._id), name: match.name } : null;
    }
    const filled = Object.entries(data).filter(([, value]) => (Array.isArray(value) ? value.length : value)).length;
    if (filled === 0) return { ok: false, message: "The AI did not write anything usable. Try a clearer description." };
    return { ok: true, data };
  } catch (error) {
    return { ok: false, message: error instanceof AiError ? error.message : "AI generation failed. Please try again." };
  }
}
