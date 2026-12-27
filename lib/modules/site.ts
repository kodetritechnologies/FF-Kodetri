import "server-only";
import { getDefaultCurrency } from "@/lib/currency";
import { connectDb } from "@/lib/db";
import { richText } from "@/lib/security/sanitize";
import { siteCached } from "@/lib/site/site-cache";
import { ModuleRecord } from "@/models/ModuleRecord";
import { isSlugSource } from "./fields";
import { fieldTitle } from "./fields";
import { getModuleBySlug, listModules, type ModuleInfo } from "./load";
import { loadLookups, recordTitle, showValue, type Lookups } from "./values";
import { themeUrl } from "@/lib/theme/url";

export interface PublicModuleCard {
  id: string;
  title: string;
  excerpt: string;
  image: string | null;
  url: string;
}

export interface PublicModuleField {
  name: string;
  label: string;
  text?: string;
  html?: string;
  files?: Array<{ url: string; name: string; kind: string }>;
}

const strip = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

const HIDDEN_PUBLIC_FIELDS = new Set([
  "image_url",
  "flag_url",
  "tint_start",
  "tint_end",
  "image_style",
  "sort_order",
  "popularity",
  "region_group",
  "finder_group",
  "is_spotlight",
  "is_featured",
  "nights",
  "price_number",
  "cta_label",
  "link",
  "dom_id",
  "route_to",
]);

/** A module whose records have pages on the website. */
export async function publicModule(slug: string): Promise<ModuleInfo | null> {
  const def = await getModuleBySlug(slug);
  return def?.publicPage && def.type === "multi_page" ? def : null;
}

const visibleFilter = (def: ModuleInfo): Record<string, unknown> => ({ module: def.id, deleted_at: null, slug: { $gt: "" }, ...(def.statusColumn ? { status: "active" } : {}) });

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean ModuleRecord row
function card(def: ModuleInfo, row: any, lookups: Lookups): PublicModuleCard {
  const data = (row.data ?? {}) as Record<string, unknown>;
  let image: string | null = null;
  let excerpt = "";
  for (const field of def.fields) {
    if (!image && field.type === "attachment" && (field.attachment_type === "image" || field.attachment_type === "images")) {
      const shown = showValue(field, data[field.name], lookups);
      if (shown.kind === "files") image = shown.files[0]?.url ?? null;
    }
    if (!excerpt && (field.type === "textarea" || field.type === "ckeditor") && data[field.name]) excerpt = cut(strip(String(data[field.name])), 160);
  }
  if (!image && typeof data.image_url === "string" && data.image_url.trim()) {
    image = themeUrl(data.image_url.trim());
  }
  return { id: String(row._id), title: recordTitle(def.slugKey, row), excerpt, image, url: `/${def.slug}/${row.slug}` };
}

/** One page of a module's records for the website, newest first. */
export async function listPublicRecords(def: ModuleInfo, options: { page?: number; limit?: number } = {}) {
  await connectDb();
  const limit = Math.min(48, Math.max(1, options.limit ?? 12));
  const filter = visibleFilter(def);
  const total = await ModuleRecord.countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, options.page ?? 1), pages);
  const rows = await ModuleRecord.find(filter).sort({ created_at: -1 }).skip((page - 1) * limit).limit(limit).lean();
  const lookups = await loadLookups(def, rows);
  return { items: rows.map((row) => card(def, row, lookups)), page, pages, total };
}

/** One record's page: its title, main image, a short description and every field. */
export async function getPublicRecord(def: ModuleInfo, slug: string) {
  if (!/^[a-z0-9-]{1,90}$/.test(slug)) return null;
  await connectDb();
  const [row, defaultCurrency] = await Promise.all([
    ModuleRecord.findOne({ ...visibleFilter(def), slug }).lean(),
    getDefaultCurrency(),
  ]);
  if (!row) return null;
  const lookups = await loadLookups(def, [row]);
  const data = (row.data ?? {}) as Record<string, unknown>;
  const summary = card(def, row, lookups);
  const fields: PublicModuleField[] = [];
  for (const field of def.fields) {
    if ((field.type === "input" && field.input_type === "password") || field.name === def.slugKey || HIDDEN_PUBLIC_FIELDS.has(field.name)) continue;
    const shown = showValue(field, data[field.name], lookups);
    if (shown.kind === "empty") continue;
    // The main image is shown at the top already.
    if (shown.kind === "files" && field.attachment_type === "image" && shown.files[0]?.url === summary.image) continue;
    if (shown.kind === "files") {
      fields.push({ name: field.name, label: fieldTitle(field), files: shown.files });
    } else if (shown.html) {
      fields.push({ name: field.name, label: fieldTitle(field), html: richText(shown.text) });
    } else {
      let text =
        field.type === "datepicker"
          ? new Date(shown.text).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
          : shown.text;
      if (
        (field.name === "price" || /(?:^|_)(price|amount|cost|fee)(?:$|_)/i.test(field.name)) &&
        /^\d+(?:\.\d+)?$/.test(text.trim())
      ) {
        const numeric = Number(text.trim());
        text = `${defaultCurrency.symbol}${numeric.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
      }
      fields.push({ name: field.name, label: fieldTitle(field), text });
    }
  }
  return { ...summary, fields, updatedAt: row.updated_at };
}

export interface ThemeModuleOptions {
  sort?: "asc" | "desc" | "order";
  filterField?: string;
  filterValue?: string;
}

/**
 * Rows for a theme's data-source="module:<slug>:<count>": title, excerpt, image, url, and every
 * field by its name as plain text (rich text fields also as "content", with their HTML).
 */
export async function themeModuleRows(
  slug: string,
  count: number,
  options: ThemeModuleOptions = {},
): Promise<Array<Record<string, string>> | null> {
  const key = `theme-mod:${slug}:${count}:${options.sort ?? "desc"}:${options.filterField ?? ""}:${options.filterValue ?? ""}`;
  return siteCached(key, async () => {
    const def = await getModuleBySlug(slug);
    if (!def) return null;
    await connectDb();
    const limit = Math.min(60, Math.max(1, count));
    const filter: Record<string, unknown> = {
      module: def.id,
      deleted_at: null,
      ...(def.statusColumn ? { status: "active" } : {}),
    };
    const sortMode = options.sort ?? "desc";
    const allRows = await ModuleRecord.find(filter)
      .sort({ created_at: sortMode === "asc" || sortMode === "order" ? 1 : -1, _id: 1 })
      .lean();
    const rows = allRows.filter((row) => {
      if (!options.filterField || options.filterValue === undefined) return true;
      const raw = (row.data as Record<string, unknown> | undefined)?.[options.filterField];
      if (typeof raw === "boolean") return (raw ? "yes" : "no") === options.filterValue.toLowerCase();
      return String(raw ?? "").trim().toLowerCase() === options.filterValue.trim().toLowerCase();
    });
    if (sortMode === "order") {
      rows.sort((a, b) => {
        const ao = Number((a.data as Record<string, unknown> | undefined)?.sort_order ?? Number.MAX_SAFE_INTEGER);
        const bo = Number((b.data as Record<string, unknown> | undefined)?.sort_order ?? Number.MAX_SAFE_INTEGER);
        if (ao !== bo) return ao - bo;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });
    }
    const sliced = rows.slice(0, limit);
    const lookups = await loadLookups(def, sliced);
    const slugField = def.fields.find((f) => f.name === def.slugKey && isSlugSource(f));
    return sliced.map((row) => {
      const summary = card(def, row, lookups);
      const data = (row.data ?? {}) as Record<string, unknown>;
      const rawImageUrl = typeof data.image_url === "string" && data.image_url.trim() ? themeUrl(data.image_url.trim()) : "";
      const out: Record<string, string> = {
        title: summary.title,
        excerpt: summary.excerpt,
        image: summary.image || rawImageUrl || "",
        url: def.publicPage && row.slug ? summary.url : "",
        slug: row.slug ?? "",
        dom_id: row.slug || String(row._id),
        booking_url: def.slug === "tours" && row.slug ? `/book-tour?tour=${row.slug}` : "",
      };
      for (const field of def.fields) {
        if (field.type === "input" && field.input_type === "password") continue;
        const rawVal = data[field.name];
        if (typeof rawVal === "string" || typeof rawVal === "number" || typeof rawVal === "boolean") {
          out[`${field.name}_key`] = String(rawVal);
        }
        const shown = showValue(field, rawVal, lookups);
        if (shown.kind === "files") out[field.name] = shown.files[0]?.url ?? "";
        else if (shown.kind === "text") {
          out[field.name] = shown.html ? strip(shown.text) : shown.text;
          if (shown.html && !out.content) out.content = richText(shown.text);
        } else out[field.name] = "";
      }
      if (!out.image && rawImageUrl) out.image = rawImageUrl;
      if (!out.title && slugField && data[slugField.name]) out.title = String(data[slugField.name]);
      if (!out.link && out.url) out.link = out.url;
      if (!out.url && out.link) out.url = out.link;
      if (!out.spot_id) out.spot_id = `spot-${out.dom_id}`;
      if (!out.spot_tab_id) out.spot_tab_id = `spot-tab-${out.dom_id}`;
      return out;
    });
  });
}

/** Sitemap rows: each module with "Is Sitemap?" on, its list page and its record pages. */
export async function moduleSitemapEntries(): Promise<Array<{ path: string; updatedAt: Date }>> {
  const defs = (await listModules()).filter((def) => def.sitemap && def.publicPage && def.type === "multi_page");
  const out: Array<{ path: string; updatedAt: Date }> = [];
  for (const def of defs) {
    const rows = await ModuleRecord.find(visibleFilter(def)).select("slug updated_at").sort({ updated_at: -1 }).limit(5000).lean();
    out.push({ path: `/${def.slug}`, updatedAt: rows[0]?.updated_at ?? new Date() });
    for (const row of rows) out.push({ path: `/${def.slug}/${row.slug}`, updatedAt: row.updated_at });
  }
  return out;
}

export interface FlyrootsPackageFact {
  label: string;
  value: string;
  icon: "duration" | "best_time" | "group_size" | "starts_from" | "transport";
}

export interface FlyrootsPackageItineraryDay {
  day: number;
  title: string;
  summary: string;
  tags: string[];
}

export interface FlyrootsPackageHotel {
  nightsLabel: string;
  name: string;
  place: string;
  stars: string;
}

export interface FlyrootsPackageReview {
  initials: string;
  name: string;
  meta: string;
  stars: string;
  comment: string;
}

export interface FlyrootsSimilarPackage {
  title: string;
  location: string;
  duration: string;
  priceDisplay: string;
  badge: string;
  image: string;
  tintStart: string;
  tintEnd: string;
  url: string;
}

export interface FlyrootsPackageDetail {
  slug: string;
  url: string;
  title: string;
  subtitle: string;
  location: string;
  duration: string;
  nights: number;
  rating: string;
  reviewCount: string;
  badge: string;
  regionLabel: string;
  themeTags: string[];
  heroImage: string;
  facts: FlyrootsPackageFact[];
  overviewTitle: { before: string; emphasis: string; after: string };
  paragraphs: string[];
  gallery: Array<{ image: string; alt: string; caption: string }>;
  highlights: string[];
  itinerary: FlyrootsPackageItineraryDay[];
  inclusions: string[];
  exclusions: string[];
  hotels: FlyrootsPackageHotel[];
  hotelNote: string;
  thingsToCarry: string[];
  faqs: Array<{ question: string; answer: string }>;
  reviews: FlyrootsPackageReview[];
  ratingBreakdown: Array<{ stars: number; pct: number }>;
  priceDisplay: string;
  priceNumber: number;
  originalPrice: string;
  discountBadge: string;
  priceNote: string;
  detailsHtml: string;
  crumbListHref: string;
  crumbListLabel: string;
  similarPackages: FlyrootsSimilarPackage[];
  updatedAt?: Date;
}

const splitLines = (value: unknown): string[] =>
  String(value ?? "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

const splitOverviewHeading = (raw: string): { before: string; emphasis: string; after: string } => {
  const cleaned = raw.trim() || "Handcrafted journey built around the best views";
  const emMatch = cleaned.match(/^(.*?)<em>(.*?)<\/em>(.*)$/i);
  if (emMatch) {
    return {
      before: strip(emMatch[1]),
      emphasis: strip(emMatch[2]),
      after: strip(emMatch[3]),
    };
  }
  const plain = strip(cleaned);
  const words = plain.split(/\s+/).filter(Boolean);
  if (words.length >= 3) {
    const splitAt = Math.max(1, words.length - 2);
    return {
      before: `${words.slice(0, splitAt).join(" ")} `,
      emphasis: words.slice(splitAt).join(" "),
      after: "",
    };
  }
  return { before: "", emphasis: plain, after: "" };
};

const capWords = (token: string): string =>
  token
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");

function defaultItinerary(title: string, location: string, nights: number): FlyrootsPackageItineraryDay[] {
  const daysCount = Math.min(10, Math.max(2, nights + 1));
  const places = location
    .split(/[·,]/)
    .map((p) => p.trim())
    .filter(Boolean);
  const basePlace = places[0] || title;
  const out: FlyrootsPackageItineraryDay[] = [];
  for (let d = 1; d <= daysCount; d++) {
    if (d === 1) {
      out.push({
        day: 1,
        title: `Arrive in ${basePlace} · Hotel check-in & local orientation`,
        summary: `Meet our local representative on arrival, transfer privately to your hotel in ${basePlace}, settle in and enjoy a relaxed evening walk around local markets and cafes.`,
        tags: [`Stay: Checked hotel, ${basePlace}`, "Meals: Dinner", "Transfer: Arrival pickup"],
      });
    } else if (d === daysCount) {
      out.push({
        day: d,
        title: `Morning leisure & drop for departure`,
        summary: `Enjoy breakfast at the hotel, pick up last-minute souvenirs if flight timing permits, and transfer comfortably in your private vehicle for your return journey home.`,
        tags: ["Meals: Breakfast", "Transfer: Hotel → Airport"],
      });
    } else {
      const stop = places[(d - 1) % places.length] || basePlace;
      out.push({
        day: d,
        title: `Explore ${stop} highlights & scenic viewpoints`,
        summary: `Full-day curated sightseeing around ${stop} with private transport, scenic photo stops, signature cultural highlights and flexible timing arranged with our destination team.`,
        tags: [`Stay: Checked hotel, ${stop}`, "Meals: Breakfast, Dinner", "Transport: Private vehicle"],
      });
    }
  }
  return out;
}

function buildRatingBreakdown(ratingStr: string): Array<{ stars: number; pct: number }> {
  const score = Math.min(5, Math.max(3.8, Number.parseFloat(ratingStr) || 4.8));
  const five = Math.min(92, Math.max(68, Math.round(70 + (score - 4.4) * 35)));
  const four = Math.max(6, Math.round((100 - five) * 0.78));
  const three = Math.max(0, 100 - five - four);
  return [
    { stars: 5, pct: five },
    { stars: 4, pct: four },
    { stars: 3, pct: three },
    { stars: 2, pct: 0 },
    { stars: 1, pct: 0 },
  ];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- a lean ModuleRecord row
function resolveRecordImage(def: ModuleInfo, row: any, lookups: Lookups, fallback = "assets/images/places/kashmir.jpg"): string {
  const data = (row.data ?? {}) as Record<string, unknown>;
  const imgField = def.fields.find(
    (f) => f.type === "attachment" && (f.attachment_type === "image" || f.attachment_type === "images"),
  );
  if (imgField) {
    const shown = showValue(imgField, data[imgField.name], lookups);
    if (shown.kind === "files" && shown.files[0]?.url) return shown.files[0].url;
  }
  if (typeof data.image_url === "string" && data.image_url.trim()) {
    return themeUrl(data.image_url.trim());
  }
  return themeUrl(fallback);
}

/**
 * Loads full Kashmir-style Flyroots package detail data for `tour-packages` or `destinations`.
 * When `def.slug === "destinations"`, prefers any matching `tour-packages` record with the
 * same slug so every destination and package detail page uses the complete rich layout.
 */
export async function getFlyrootsPackageDetail(
  def: ModuleInfo,
  slug: string,
): Promise<FlyrootsPackageDetail | null> {
  if (!/^[a-z0-9-]{1,90}$/.test(slug)) return null;
  await connectDb();

  const [sourceRow, defaultCurrency] = await Promise.all([
    ModuleRecord.findOne({ ...visibleFilter(def), slug }).lean(),
    getDefaultCurrency(),
  ]);
  if (!sourceRow) return null;

  let effectiveDef = def;
  let effectiveRow = sourceRow;

  if (def.slug === "destinations") {
    const pkgDef = await getModuleBySlug("tour-packages");
    if (pkgDef) {
      const matchingPkg = await ModuleRecord.findOne({ ...visibleFilter(pkgDef), slug }).lean();
      if (matchingPkg) {
        effectiveDef = pkgDef;
        effectiveRow = matchingPkg;
      }
    }
  }

  const lookups = await loadLookups(effectiveDef, [effectiveRow]);
  const data = (effectiveRow.data ?? {}) as Record<string, unknown>;

  const title = recordTitle(effectiveDef.slugKey, effectiveRow) || slug;
  const location = String(data.location ?? title).trim();
  const duration = String(data.duration ?? data.ideal_trip ?? "5N / 6D").trim() || "5N / 6D";
  const nightsRaw = Number(data.nights ?? (duration.match(/(\d+)\s*N/i)?.[1] || 4));
  const nights = Number.isFinite(nightsRaw) && nightsRaw > 0 ? Math.min(20, Math.round(nightsRaw)) : 4;

  const rawPriceDisplay = String(data.price_display ?? data.starting_price ?? "").trim();
  const parsedPriceNumber = Number(
    data.price_number ?? (rawPriceDisplay.replace(/[^\d]/g, "") || 12000),
  );
  const priceNumber = Number.isFinite(parsedPriceNumber) && parsedPriceNumber > 0 ? parsedPriceNumber : 12000;
  const priceDisplay =
    rawPriceDisplay || `${defaultCurrency.symbol}${priceNumber.toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

  const regionKey = String(data.region ?? data.finder_group ?? "india").trim().toLowerCase();
  const regionLabel = regionKey === "intl" || regionKey === "international" ? "International" : "India";

  const themeTags = String(data.themes ?? "")
    .split(/\s+/)
    .map((t) => capWords(t))
    .filter((t) => t && t.toLowerCase() !== "featured")
    .slice(0, 3);

  const rating = String(data.rating ?? "4.8").trim() || "4.8";
  const reviewCount = String(data.review_count ?? "140 reviews").trim() || "140 reviews";
  const heroImage = resolveRecordImage(effectiveDef, effectiveRow, lookups);

  // Gallery photos: prefer uploaded Attachment files, then theme/URL paths, then pad to 5 mosaic slots
  const gallery: Array<{ image: string; alt: string; caption: string }> = [];
  const galleryField = effectiveDef.fields.find((f) => f.name === "gallery" && f.type === "attachment");
  if (galleryField) {
    const shownGallery = showValue(galleryField, data.gallery, lookups);
    if (shownGallery.kind === "files") {
      for (const file of shownGallery.files) {
        if (file.url) {
          gallery.push({
            image: file.url,
            alt: `${title} — ${file.name || "Highlight"}`,
            caption: file.name ? file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ") : title,
          });
        }
      }
    }
  }
  for (const line of splitLines(data.gallery_urls)) {
    const [rawPath, rawCaption] = line.split("|").map((s) => s.trim());
    if (!rawPath) continue;
    gallery.push({
      image: themeUrl(rawPath),
      alt: rawCaption ? `${title} — ${rawCaption}` : title,
      caption: rawCaption || title,
    });
  }
  const fallbackPool = [
    heroImage,
    themeUrl("assets/images/places/kashmir.jpg"),
    themeUrl("assets/images/places/kerala.jpg"),
    themeUrl("assets/images/places/manali.jpg"),
    themeUrl("assets/images/places/goa.jpg"),
  ];
  const captionPool = [
    title,
    `${location.split("·")[0]?.trim() || title} views`,
    "Scenic stays",
    "Curated sights",
    "Local experiences",
  ];
  while (gallery.length < 5) {
    const idx = gallery.length;
    gallery.push({
      image: idx === 0 ? heroImage : fallbackPool[idx % fallbackPool.length],
      alt: `${title} — ${captionPool[idx] || title}`,
      caption: captionPool[idx] || title,
    });
  }

  const rawDescription = strip(String(data.description ?? "")) ||
    `Explore ${location} on a thoughtfully paced ${duration} Flyroots itinerary with checked hotels, private transfers and 24×7 travel desk support.`;
  const paragraphs = String(data.description ?? "")
    .split(/\n{2,}/)
    .map((p) => strip(p))
    .filter(Boolean);

  const highlightsRaw = splitLines(data.highlights);
  const highlights = highlightsRaw.length > 0
    ? highlightsRaw
    : [
        `Comfortable ${nights}-night stay in handpicked checked hotels`,
        `Guided sightseeing covering ${location}`,
        "Private transfers for airport pickup, drop and excursions",
        "Daily hotel breakfast as per your chosen meal plan",
        "Zero hidden charges with transparent payment milestones",
        "Dedicated 24×7 WhatsApp support from our Flyroots team",
      ];

  const itineraryRaw = splitLines(data.itinerary).map((line, index) => {
    const [rawTitle = "", rawSummary = "", rawTags = ""] = line.split("|").map((s) => s.trim());
    const tags = rawTags
      .split(";")
      .map((t) => t.trim())
      .filter(Boolean);
    return {
      day: index + 1,
      title: rawTitle || `Day ${index + 1} in ${title}`,
      summary: rawSummary || `Curated sightseeing and transfers in ${location}.`,
      tags: tags.length > 0 ? tags : ["Breakfast included", "Private transfer"],
    };
  });
  const itinerary = itineraryRaw.length > 0 ? itineraryRaw : defaultItinerary(title, location, nights);

  const inclusionsRaw = splitLines(data.inclusions);
  const inclusions = inclusionsRaw.length > 0
    ? inclusionsRaw
    : [
        `${nights} nights accommodation in verified 3★/4★ hotels`,
        "Daily breakfast at your hotel",
        "Private air-conditioned vehicle for all transfers & tours",
        "All airport pickups, drops, tolls and driver allowances",
        "24×7 on-trip WhatsApp concierge from Flyroots",
      ];

  const exclusionsRaw = splitLines(data.exclusions);
  const exclusions = exclusionsRaw.length > 0
    ? exclusionsRaw
    : [
        "Airfare / train tickets unless requested in your quote",
        "Lunches, personal snacks and room service charges",
        "Monument entry fees or optional adventure activities",
        "Travel insurance & personal shopping expenses",
      ];

  const hotelsRaw = splitLines(data.hotels).map((line) => {
    const [nightsLabel = `${nights} nights`, name = `${title} Partner Hotel`, place = location, stars = "★★★"] = line
      .split("|")
      .map((s) => s.trim());
    return { nightsLabel, name, place, stars };
  });
  const hotels = hotelsRaw.length > 0
    ? hotelsRaw
    : [
        {
          nightsLabel: `${nights} nights`,
          name: `Checked ${title} Partner Hotel`,
          place: location.split("·")[0]?.trim() || title,
          stars: "★★★",
        },
      ];

  const carryRaw = splitLines(data.things_to_carry);
  const thingsToCarry = carryRaw.length > 0
    ? carryRaw
    : [
        "Photo ID / Passport",
        "Comfortable walking shoes",
        "Weather-appropriate jacket",
        "Sunscreen & sunglasses",
        "Power bank & universal adapter",
      ];

  const faqsRaw = splitLines(data.faqs)
    .map((line) => {
      const [question = "", answer = ""] = line.split("|").map((s) => s.trim());
      return { question, answer };
    })
    .filter((f) => f.question && f.answer);
  const faqs = faqsRaw.length > 0
    ? faqsRaw
    : [
        {
          question: `Can I customize this ${title} itinerary?`,
          answer: `Yes! Every Flyroots ${title} package can be tailored around your travel dates, hotel category, room configuration and departure airport.`,
        },
        {
          question: "Are flights included in the starting price?",
          answer: "The listed base rate covers land arrangements (hotels, transfers and sightseeing). Message us with your departure city for an all-inclusive airfare + land quote.",
        },
        {
          question: "How does booking confirmation work?",
          answer: "Pay 25% to lock hotels and dates, receive instant confirmation vouchers, and pay the remaining milestones closer to departure.",
        },
      ];

  const reviewsRaw = splitLines(data.reviews)
    .map((line) => {
      const [initials = "FR", name = "Verified Traveller", meta = `${title} trip`, stars = "★★★★★", comment = ""] = line
        .split("|")
        .map((s) => s.trim());
      return { initials, name, meta, stars, comment };
    })
    .filter((r) => r.comment);
  const reviews = reviewsRaw.length > 0
    ? reviewsRaw
    : [
        {
          initials: "AR",
          name: "Arjun R.",
          meta: "Family trip · Verified booking",
          stars: "★★★★★",
          comment: `Everything on our ${title} trip ran smoothly from airport pickup to hotel check-in. Zero surprises and quick WhatsApp replies whenever we needed help.`,
        },
        {
          initials: "SN",
          name: "Sneha N.",
          meta: "Couple getaway · Verified booking",
          stars: "★★★★★",
          comment: `Great pacing and clean hotels in ${location}. Would gladly book our next holiday with Flyroots again.`,
        },
      ];

  // Similar packages from Tour Packages module (3 other items sorted cleanly)
  const tourPkgDef = effectiveDef.slug === "tour-packages" ? effectiveDef : await getModuleBySlug("tour-packages");
  let similarPackages: FlyrootsSimilarPackage[] = [];
  if (tourPkgDef) {
    const similarCandidates = await ModuleRecord.find({
      ...visibleFilter(tourPkgDef),
      slug: { $ne: effectiveRow.slug },
    })
      .sort({ created_at: 1, _id: 1 })
      .lean();
    similarCandidates.sort((a, b) => {
      const ao = Number((a.data as Record<string, unknown> | undefined)?.sort_order ?? Number.MAX_SAFE_INTEGER);
      const bo = Number((b.data as Record<string, unknown> | undefined)?.sort_order ?? Number.MAX_SAFE_INTEGER);
      return ao - bo;
    });
    const topThree = similarCandidates.slice(0, 3);
    const similarLookups = await loadLookups(tourPkgDef, topThree);
    similarPackages = topThree.map((candidate) => {
      const cd = (candidate.data ?? {}) as Record<string, unknown>;
      return {
        title: recordTitle(tourPkgDef.slugKey, candidate) || candidate.slug,
        location: String(cd.location ?? "").trim(),
        duration: String(cd.duration ?? "4N / 5D").trim(),
        priceDisplay: String(cd.price_display ?? "₹14,000").trim(),
        badge: String(cd.badge ?? "").trim(),
        image: resolveRecordImage(tourPkgDef, candidate, similarLookups),
        tintStart: String(cd.tint_start ?? "#2f6b3a").trim() || "#2f6b3a",
        tintEnd: String(cd.tint_end ?? "#0f2a17").trim() || "#0f2a17",
        url: `/${tourPkgDef.slug}/${candidate.slug}`,
      };
    });
  }

  return {
    slug: effectiveRow.slug || slug,
    url: `/${def.slug}/${slug}`,
    title,
    subtitle: String(data.subtitle ?? location).trim() || location,
    location,
    duration,
    nights,
    rating,
    reviewCount,
    badge: String(data.badge ?? (data.is_spotlight ? "Featured" : "")).trim(),
    regionLabel,
    themeTags,
    heroImage,
    facts: [
      { label: "Duration", value: duration, icon: "duration" },
      { label: "Best time", value: String(data.best_time ?? "Year-round").trim() || "Year-round", icon: "best_time" },
      { label: "Group size", value: String(data.group_size ?? "2 – 12 people").trim() || "2 – 12 people", icon: "group_size" },
      { label: "Starts from", value: String(data.starts_from ?? "Kochi / Kozhikode").trim() || "Kochi / Kozhikode", icon: "starts_from" },
      { label: "Transport", value: String(data.transport ?? "Private cab").trim() || "Private cab", icon: "transport" },
    ],
    overviewTitle: splitOverviewHeading(
      String(data.overview_title ?? `${title} Highlights & Scenic Stays`),
    ),
    paragraphs: paragraphs.length > 0 ? paragraphs : [rawDescription],
    gallery: gallery.slice(0, 5),
    highlights,
    itinerary,
    inclusions,
    exclusions,
    hotels,
    hotelNote:
      String(data.hotel_note ?? "").trim() ||
      "Want 4★ or 5★ upgrades? Ask for an upgraded quote — we tailor every stay to your budget.",
    thingsToCarry,
    faqs,
    reviews,
    ratingBreakdown: buildRatingBreakdown(rating),
    priceDisplay,
    priceNumber,
    originalPrice: String(data.original_price ?? "").trim(),
    discountBadge: String(data.discount_badge ?? "").trim(),
    priceNote: String(data.price_note ?? "per person, twin sharing").trim() || "per person, twin sharing",
    detailsHtml: typeof data.details === "string" && data.details.trim() ? richText(data.details) : "",
    crumbListHref: def.slug === "destinations" ? "/destinations" : "/packages",
    crumbListLabel: def.slug === "destinations" ? "Destinations" : "Packages",
    similarPackages,
    updatedAt: effectiveRow.updated_at,
  };
}
