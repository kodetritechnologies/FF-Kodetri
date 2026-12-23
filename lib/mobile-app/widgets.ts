// The mobile app's screens and widgets, shared by the editor (browser), the server and the API.
// A screen's content is { theme_color, sections: [{ id, type, visible, content_json }] }.

export const COLOR_KEYS = ["primary", "onPrimary", "secondary", "onSecondary", "background", "onBackground", "surface", "onSurface"] as const;
export type ColorKey = (typeof COLOR_KEYS)[number];
export type ColorSet = Record<ColorKey, string>;
export interface ThemeColors {
  light: ColorSet;
  dark: ColorSet;
}

export const COLOR_LABELS: Record<ColorKey, string> = {
  primary: "Primary",
  onPrimary: "On Primary",
  secondary: "Secondary",
  onSecondary: "On Secondary",
  background: "Background",
  onBackground: "On Background",
  surface: "Surface",
  onSurface: "On Surface",
};

export const DEFAULT_COLORS: ThemeColors = {
  light: { primary: "#F27F0C", onPrimary: "#FFFFFF", secondary: "#063F5C", onSecondary: "#FFFFFF", background: "#FFFFFF", onBackground: "#1B1B1B", surface: "#F6F6F6", onSurface: "#1B1B1B" },
  dark: { primary: "#F59A3D", onPrimary: "#1B1B1B", secondary: "#7CC4E8", onSecondary: "#0B1A22", background: "#121212", onBackground: "#F2F2F2", surface: "#1E1E1E", onSurface: "#F2F2F2" },
};

const HEX = /^#[0-9a-f]{6}$/i;

export function cleanColors(input: unknown, fallback: ThemeColors = DEFAULT_COLORS): ThemeColors {
  const source = (input && typeof input === "object" ? input : {}) as Record<string, Record<string, unknown> | undefined>;
  const pick = (mode: "light" | "dark") => Object.fromEntries(COLOR_KEYS.map((key) => [key, HEX.test(String(source[mode]?.[key] ?? "")) ? String(source[mode]![key]).toUpperCase() : fallback[mode][key]])) as ColorSet;
  return { light: pick("light"), dark: pick("dark") };
}

/** The app's built-in screens. Sections of "home" and custom pages are the whole screen; on the others they show above the screen's own content. */
export interface AppScreen {
  slug: string;
  title: string;
  description: string;
  storeOnly?: boolean;
}

export const APP_SCREENS: AppScreen[] = [
  { slug: "home", title: "Home", description: "The first screen of the app." },
  { slug: "categories", title: "Categories", description: "All product categories.", storeOnly: true },
  { slug: "category-details", title: "Category Details", description: "The products of one category.", storeOnly: true },
  { slug: "shop", title: "Shop", description: "Every product, with filters.", storeOnly: true },
  { slug: "search", title: "Search", description: "Product search.", storeOnly: true },
  { slug: "product-details", title: "Product Details", description: "One product.", storeOnly: true },
  { slug: "cart", title: "Cart", description: "The cart.", storeOnly: true },
  { slug: "wishlist", title: "Wishlist", description: "Saved products.", storeOnly: true },
  { slug: "orders", title: "My Orders", description: "The customer's orders.", storeOnly: true },
  { slug: "account", title: "Account", description: "Sign in, profile, addresses and wallet." },
  { slug: "blogs", title: "Blogs", description: "Blog posts." },
];

/** "My Summer_Sale!" → "my-summer-sale". Letters of every language are kept. */
export function screenSlug(name: string): string {
  return name
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[_\s]+/g, "-")
    .replace(/[^\p{L}\p{N}-]+/gu, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);
}

export type WidgetType =
  | "spacer"
  | "divider"
  | "text_block"
  | "rich_text"
  | "search"
  | "slider"
  | "banner"
  | "blog"
  | "icon_button"
  | "trust_badges"
  | "categories"
  | "products"
  | "price_filter"
  | "faq"
  | "formbuilder"
  | "modulebuilder";

export interface WidgetDef {
  type: WidgetType;
  label: string;
  /** Bootstrap Icons name. */
  icon: string;
  storeOnly?: boolean;
  /** Most of this widget one screen may have. */
  max?: number;
  /** Divider line drawn above this entry in the widget list. */
  groupStart?: boolean;
}

export const WIDGETS: WidgetDef[] = [
  { type: "spacer", label: "Spacer", icon: "distribute-vertical" },
  { type: "divider", label: "Divider", icon: "hr" },
  { type: "text_block", label: "Text Block", icon: "text-paragraph" },
  { type: "rich_text", label: "Rich Text", icon: "journal-richtext" },
  { type: "search", label: "Search", icon: "search", max: 1, groupStart: true },
  { type: "slider", label: "Slider", icon: "images" },
  { type: "banner", label: "Banner", icon: "card-image" },
  { type: "blog", label: "Blog", icon: "journal-text" },
  { type: "icon_button", label: "Icon Button", icon: "grid-3x2-gap" },
  { type: "trust_badges", label: "Trust / Assurance", icon: "patch-check" },
  { type: "categories", label: "Categories", icon: "diagram-3", storeOnly: true },
  { type: "products", label: "Products", icon: "bag", storeOnly: true },
  { type: "price_filter", label: "Product Price Range", icon: "currency-exchange", storeOnly: true },
  { type: "faq", label: "FAQ", icon: "question-circle", groupStart: true },
  { type: "formbuilder", label: "Form Builder", icon: "ui-checks" },
  { type: "modulebuilder", label: "Module Builder", icon: "boxes" },
];

export const widgetDef = (type: string) => WIDGETS.find((item) => item.type === type);
/** Most sections on one screen. */
export const MAX_SECTIONS = 40;

export interface Section {
  id: string;
  type: WidgetType;
  visible: boolean;
  content_json: Record<string, unknown>;
}

export interface ScreenContent {
  theme_color: ThemeColors;
  sections: Section[];
}

export const BANNER_TYPES = {
  carousel: { label: "Carousel", icon: "collection-play", help: "Auto-playing slideshow with indicators. Best for hero banners and promotional campaigns.", min: 2, max: 5, recommended: 3, layouts: { full_width: "Full Width" } },
  horizontal_scroll: { label: "Horizontal Scroll", icon: "arrow-left-right", help: "Swipeable cards where next card peeks from edge. Perfect for flash sales and deals.", min: 3, max: 10, recommended: 5, layouts: { card_peek: "Card Peek" } },
  grid: { label: "Grid", icon: "grid", help: "Multi-column layout. Ideal for category navigation.", min: 2, max: 12, recommended: 4, layouts: { two_column: "Two Column", three_column: "Three Column", four_column: "Four Column" } },
  stacked_cards: { label: "Stacked Cards", icon: "stack", help: "Overlapping cards with depth effect. Great for featured collections.", min: 2, max: 4, recommended: 2, layouts: { overlap: "Overlap" } },
  single: { label: "Single", icon: "image", help: "Simple full-width banner. Best for announcements.", min: 1, max: 1, recommended: 1, layouts: { full_width: "Full Width" } },
} as const;
export type BannerType = keyof typeof BANNER_TYPES;

export const BANNER_DEFAULTS: Record<BannerType, Record<string, number | boolean>> = {
  carousel: { border_radius: 12, height: 200, auto_play: true, auto_play_interval: 3000, show_indicators: true },
  horizontal_scroll: { border_radius: 12, card_width: 0.85, card_height: 180, peek_amount: 20, spacing: 12 },
  grid: { border_radius: 12, columns: 2, aspect_ratio: 1.3, spacing: 10 },
  stacked_cards: { border_radius: 12, visible_cards: 2, overlap_offset: 24, card_height: 200 },
  single: { border_radius: 12, height: 200 },
};

export const LINK_TYPES = { product: "Product", category: "Category", mobile_page: "Mobile App Page", url: "Web Address" } as const;
export type LinkType = keyof typeof LINK_TYPES;

export const PRODUCT_SOURCES = {
  latest_products: "Latest Products",
  parent_category: "From a Category",
  specific_category: "Specific Categories",
  random_category: "Random Products",
  featured_products: "Featured",
  hot_products: "Hot",
  trending_products: "Trending",
  recommended_products: "Recommended",
  discounted_products: "On Sale",
} as const;

export const CATEGORY_SOURCES = { parent_category: "Top-level", specific_category: "Specific", random_category: "Random", children: "Sub-categories of" } as const;
export const BLOG_SOURCES = { latest: "Latest Posts", featured: "Featured Posts", blog_category: "From Categories" } as const;
export const FAQ_SOURCES = { specific_faq: "One FAQ", all_faqs: "All FAQs", random_faqs: "Random Questions" } as const;
export const PRICE_FILTERS = { below: "Below a price", range: "Price range", multiple: "Multiple price points" } as const;
export const MODULE_DISPLAYS = { grid: "Grid", list: "List", card: "Card" } as const;

// ---------------------------------------------------------------------------------------------
// Cleaning: every section is rebuilt from known keys only, with numbers clamped, so the stored
// JSON is always what the app expects, whatever the browser sent.

type Raw = Record<string, unknown>;
const obj = (value: unknown): Raw => (value && typeof value === "object" && !Array.isArray(value) ? (value as Raw) : {});
const text = (value: unknown, max = 200) => (typeof value === "string" || typeof value === "number" ? String(value).slice(0, max) : "");
const num = (value: unknown, fallback: number, min: number, max: number) => {
  const parsed = typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));
  return Number.isFinite(parsed) ? Math.min(max, Math.max(min, parsed)) : fallback;
};
const int = (value: unknown, fallback: number, min: number, max: number) => Math.round(num(value, fallback, min, max));
const bool = (value: unknown, fallback: boolean) => (typeof value === "boolean" ? value : value === "true" ? true : value === "false" ? false : fallback);
type Choice<C> = C extends readonly (infer T)[] ? T : keyof C & string;
const oneOf = <C extends readonly string[] | Record<string, unknown>>(value: unknown, choices: C, fallback: Choice<C> | ""): Choice<C> => {
  const list = (Array.isArray(choices) ? choices : Object.keys(choices)) as string[];
  return (list.includes(value as string) ? value : fallback) as Choice<C>;
};
const color = (value: unknown, fallback: string) => {
  const raw = String(value ?? "");
  if (HEX.test(raw)) return raw.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(raw)) return `#${raw.slice(1).split("").map((c) => c + c).join("")}`.toUpperCase();
  return fallback;
};
const slugs = (value: unknown, max = 50) => (Array.isArray(value) ? [...new Set(value.map((item) => text(item, 120)).filter(Boolean))].slice(0, max) : []);
/** A picked image: { id, url } where url is the media address ("/media/…"). */
const image = (value: unknown) => {
  const raw = obj(value);
  const url = text(raw.url, 500);
  return url && (url.startsWith("/media/") || /^https?:\/\//.test(url)) ? { id: text(raw.id, 40), url } : null;
};
const ref = (value: unknown) => {
  const raw = obj(value);
  const slug = text(raw.value, 120);
  return slug ? { value: slug, label: text(raw.label, 200) } : null;
};

export function cleanLink(value: unknown) {
  const raw = obj(value);
  const type = oneOf(raw.link_type, LINK_TYPES, "");
  const target = ref(raw.link);
  if (!type || !target) return { link_type: "", link: null };
  if (type === "url" && !/^https?:\/\//i.test(target.value) && !target.value.startsWith("/")) return { link_type: "", link: null };
  return { link_type: type, link: target };
}

/** A fresh section's settings. */
export function initialContent(type: WidgetType): Raw {
  return cleanContent(type, {});
}

export function cleanContent(type: WidgetType, input: unknown, cleanHtml: (html: string) => string = (html) => html): Raw {
  const c = obj(input);
  switch (type) {
    case "spacer":
      return { height: int(c.height, 20, 0, 200) };
    case "divider":
      return { color: color(c.color, "#CCCCCC"), thickness: int(c.thickness, 1, 1, 20), indent: int(c.indent, 0, 0, 100), gap: int(c.gap, 0, 0, 100) };
    case "text_block":
      return { text: text(c.text, 2000), size: int(c.size, 16, 8, 72), weight: oneOf(c.weight, ["normal", "bold"], "normal"), alignment: oneOf(c.alignment, ["left", "center", "right"], "left"), color: color(c.color, "") };
    case "rich_text":
      return { html_content: cleanHtml(text(c.html_content, 50_000)) };
    case "search":
      return { name: text(c.name, 80), placeholder: text(c.placeholder, 120) || "Search products..." };
    case "slider": {
      const full = bool(c.full_screen, false);
      return { slider_id: text(c.slider_id, 120), full_screen: full, height: full ? null : int(c.height, 200, 80, 600) };
    }
    case "banner": {
      const first = obj(Array.isArray(c.banners) ? c.banners[0] : null);
      const bannerType = oneOf(first.type, BANNER_TYPES, "");
      if (!bannerType) return { banners: [] };
      const spec = BANNER_TYPES[bannerType];
      const defaults = BANNER_DEFAULTS[bannerType];
      const raw = obj(first.config);
      const config: Raw = { border_radius: int(raw.border_radius, 12, 0, 60) };
      if (bannerType === "carousel") Object.assign(config, { height: int(raw.height, 200, 80, 600), auto_play: bool(raw.auto_play, true), auto_play_interval: int(raw.auto_play_interval, 3000, 1000, 20000), show_indicators: bool(raw.show_indicators, true) });
      if (bannerType === "horizontal_scroll") Object.assign(config, { card_width: num(raw.card_width, 0.85, 0.3, 1), card_height: int(raw.card_height, 180, 60, 600), peek_amount: int(raw.peek_amount, 20, 0, 120), spacing: int(raw.spacing, 12, 0, 60) });
      if (bannerType === "grid") Object.assign(config, { columns: int(raw.columns, 2, 1, 4), aspect_ratio: num(raw.aspect_ratio, 1.3, 0.3, 4), spacing: int(raw.spacing, 10, 0, 60) });
      if (bannerType === "stacked_cards") Object.assign(config, { visible_cards: int(raw.visible_cards, 2, 1, 4), overlap_offset: int(raw.overlap_offset, 24, 0, 80), card_height: int(raw.card_height, 200, 80, 600) });
      if (bannerType === "single") Object.assign(config, { height: int(raw.height, Number(defaults.height), 60, 600) });
      const items = (Array.isArray(first.items) ? first.items : []).slice(0, spec.max).map((item) => ({ ...cleanLink(item), image: image(obj(item).image) }));
      return { banners: [{ type: bannerType, layout: oneOf(first.layout, spec.layouts as Record<string, string>, Object.keys(spec.layouts)[0]), config, items }] };
    }
    case "blog": {
      const source = oneOf(c.blog_type, BLOG_SOURCES, "latest");
      return { heading: text(c.heading, 120), blog_type: source, no_of_blog: int(c.no_of_blog, 6, 1, 30), category_ids: source === "blog_category" ? slugs(c.category_ids) : [], view: oneOf(c.view, ["list", "horizontal"], "horizontal") };
    }
    case "icon_button": {
      const columns = int(c.no_of_columns, 4, 1, 5);
      const list = Array.isArray(c.columns) ? c.columns : [];
      return { no_of_columns: columns, columns: Array.from({ length: columns }, (_, index) => ({ link_text: text(obj(list[index]).link_text, 40), ...cleanLink(list[index]), image: image(obj(list[index]).image) })) };
    }
    case "trust_badges": {
      const cards = (Array.isArray(c.cards) ? c.cards : [{}, {}, {}, {}]).slice(0, 12).map((card) => ({ image: image(obj(card).image), heading: text(obj(card).heading, 80), text: text(obj(card).text, 300), footer: text(obj(card).footer, 80) }));
      return { eyebrow: text(c.eyebrow, 60), title: text(c.title, 120), subtitle: text(c.subtitle, 300), no_of_columns: int(c.no_of_columns, 2, 1, 4), cards: cards.length ? cards : [{ image: null, heading: "", text: "", footer: "" }] };
    }
    case "categories": {
      const source = oneOf(c.category_type, CATEGORY_SOURCES, "parent_category");
      const view = oneOf(c.view, ["grid", "list"], "grid");
      return {
        heading: text(c.heading, 120),
        subheading: text(c.subheading, 200),
        category_type: source,
        parent: source === "children" ? text(c.parent, 120) : "",
        category_ids: source === "specific_category" ? slugs(c.category_ids) : [],
        view,
        rows: int(c.rows, 2, 1, 10),
        columns: int(c.columns, 4, 1, 6),
        no_of_items: int(c.no_of_items, 6, 1, 50),
        list_view_type: oneOf(c.list_view_type, ["vertical", "horizontal"], "horizontal"),
        show_image: bool(c.show_image, true),
      };
    }
    case "products": {
      const source = oneOf(c.category_type, PRODUCT_SOURCES, "latest_products");
      return {
        heading: text(c.heading, 120),
        subheading: text(c.subheading, 200),
        category_type: source,
        parent: source === "parent_category" ? text(c.parent, 120) : "",
        category_ids: source === "specific_category" ? slugs(c.category_ids) : [],
        count: int(c.count, 8, 1, 50),
        view: oneOf(c.view, ["grid", "list"], "grid"),
        columns: int(c.columns, 2, 1, 4),
        aspect_ratio: num(c.aspect_ratio, 0.68, 0.3, 2),
        spacing: int(c.spacing, 10, 0, 40),
        list_view_type: oneOf(c.list_view_type, ["vertical", "horizontal"], "horizontal"),
        infinite_scroll: bool(c.infinite_scroll, false),
        show_view_all: bool(c.show_view_all, true),
      };
    }
    case "price_filter": {
      const kind = oneOf(c.filter_type, PRICE_FILTERS, "below");
      const wanted = kind === "below" ? 1 : kind === "range" ? 2 : 8;
      const points = (Array.isArray(c.price_points) ? c.price_points : []).map((value) => int(value, -1, -1, 100_000_000)).filter((value) => value >= 0);
      const sorted = [...new Set(points)].sort((a, b) => a - b).slice(0, wanted);
      return { heading: text(c.heading, 120), filter_type: kind, price_points: sorted.length ? sorted : kind === "multiple" ? [1000, 5000, 10000] : kind === "range" ? [0, 1000] : [500], show_slider: bool(c.show_slider, false) };
    }
    case "faq": {
      const source = oneOf(c.faq_type, FAQ_SOURCES, "all_faqs");
      const showTitle = bool(c.show_title, true);
      return { faq_type: source, faq_id: source === "specific_faq" ? ref(c.faq_id) : null, no_of_faqs: int(c.no_of_faqs, 5, 1, 50), show_title: showTitle, title: showTitle ? text(c.title, 120) : "" };
    }
    case "formbuilder":
      return { form_id: ref(c.form_id), title: text(c.title, 120) };
    case "modulebuilder": {
      const display = oneOf(c.display_type, MODULE_DISPLAYS, "card");
      const showTitle = bool(c.show_title, true);
      return { module_id: ref(c.module_id), display_type: display, columns: int(c.columns, 2, 1, 4), list_type: oneOf(c.list_type, ["vertical", "horizontal"], "vertical"), item_count: int(c.item_count, 10, 1, 50), show_title: showTitle, title: showTitle ? text(c.title, 120) : "" };
    }
  }
}

let counter = 0;
/** A section id that stays the same while the section is moved or edited. */
export const newSectionId = (type: string) => `${type}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Rebuilds a screen's content from anything sent, dropping unknown widgets and store widgets on non-store sites. */
export function cleanScreen(input: unknown, options: { store: boolean; cleanHtml?: (html: string) => string; colors?: ThemeColors }): ScreenContent {
  const raw = Array.isArray(input) ? { sections: input } : obj(input);
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  const sections: Section[] = [];
  for (const item of Array.isArray(raw.sections) ? raw.sections : []) {
    const row = obj(item);
    const def = widgetDef(String(row.type));
    if (!def || (def.storeOnly && !options.store)) continue;
    const used = counts.get(def.type) ?? 0;
    if (def.max && used >= def.max) continue;
    if (sections.length >= MAX_SECTIONS) break;
    counts.set(def.type, used + 1);
    let id = text(row.id, 60).replace(/[^\w-]/g, "");
    if (!id || seen.has(id)) id = newSectionId(def.type);
    seen.add(id);
    sections.push({ id, type: def.type, visible: bool(row.visible, true), content_json: cleanContent(def.type, row.content_json, options.cleanHtml) });
  }
  return { theme_color: cleanColors(raw.theme_color, options.colors), sections };
}

/** Problems that stop a section from showing anything useful, for the editor's Save check. */
export function sectionProblems(section: Section): string[] {
  const c = section.content_json;
  switch (section.type) {
    case "slider":
      return c.slider_id ? [] : ["Choose a slider."];
    case "banner": {
      const banner = (c.banners as Array<{ type: BannerType; items: Array<{ image: unknown; link_type: string; link: unknown }> }>)[0];
      if (!banner) return ["Choose a banner type."];
      const spec = BANNER_TYPES[banner.type];
      const lines: string[] = [];
      if (banner.items.length < spec.min) lines.push(`Add at least ${spec.min} item(s) for the ${spec.label} type.`);
      banner.items.forEach((item, index) => {
        if (!item.image) lines.push(`Item ${index + 1}: choose an image.`);
      });
      return lines;
    }
    case "blog":
      return c.blog_type === "blog_category" && !(c.category_ids as string[]).length ? ["Choose at least one blog category."] : [];
    case "categories":
      if (c.category_type === "specific_category" && !(c.category_ids as string[]).length) return ["Choose at least one category."];
      if (c.category_type === "children" && !c.parent) return ["Choose the parent category."];
      return [];
    case "products":
      if (c.category_type === "parent_category" && !c.parent) return ["Choose the category."];
      if (c.category_type === "specific_category" && !(c.category_ids as string[]).length) return ["Choose at least one category."];
      return [];
    case "icon_button":
      return (c.columns as Array<{ link_text: string }>).flatMap((column, index) => (column.link_text ? [] : [`Icon Button ${index + 1}: enter the link text.`]));
    case "faq":
      return c.faq_type === "specific_faq" && !c.faq_id ? ["Choose a FAQ."] : [];
    case "formbuilder":
      return c.form_id ? [] : ["Choose a form."];
    case "modulebuilder":
      return c.module_id ? [] : ["Choose a module."];
    default:
      return [];
  }
}
