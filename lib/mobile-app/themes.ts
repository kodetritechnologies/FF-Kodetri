import { initialContent, newSectionId, type Section, type ThemeColors, type WidgetType } from "./widgets";

export interface MobileTheme {
  slug: string;
  name: string;
  version: string;
  description: string;
  colors: ThemeColors;
}

export const MOBILE_THEMES: MobileTheme[] = [
  {
    slug: "classic",
    name: "Classic",
    version: "1.0.0",
    description: "Warm orange with deep blue. A safe start for any store.",
    colors: {
      light: { primary: "#F27F0C", onPrimary: "#FFFFFF", secondary: "#063F5C", onSecondary: "#FFFFFF", background: "#FFFFFF", onBackground: "#1B1B1B", surface: "#F6F6F6", onSurface: "#1B1B1B" },
      dark: { primary: "#F59A3D", onPrimary: "#1B1B1B", secondary: "#7CC4E8", onSecondary: "#0B1A22", background: "#121212", onBackground: "#F2F2F2", surface: "#1E1E1E", onSurface: "#F2F2F2" },
    },
  },
  {
    slug: "fresh",
    name: "Fresh",
    version: "1.0.0",
    description: "Green and mint, for groceries, health and organic shops.",
    colors: {
      light: { primary: "#2E9E5B", onPrimary: "#FFFFFF", secondary: "#F4B400", onSecondary: "#1B1B1B", background: "#FAFFFB", onBackground: "#14301F", surface: "#EEF7F1", onSurface: "#14301F" },
      dark: { primary: "#5CCB8A", onPrimary: "#0D2016", secondary: "#FFD45C", onSecondary: "#1B1B1B", background: "#0F1712", onBackground: "#E6F4EA", surface: "#18241C", onSurface: "#E6F4EA" },
    },
  },
  {
    slug: "midnight",
    name: "Midnight",
    version: "1.0.0",
    description: "Black and violet, for fashion, electronics and premium brands.",
    colors: {
      light: { primary: "#5B3FD9", onPrimary: "#FFFFFF", secondary: "#111111", onSecondary: "#FFFFFF", background: "#FFFFFF", onBackground: "#111111", surface: "#F3F1FB", onSurface: "#111111" },
      dark: { primary: "#9C88FF", onPrimary: "#140B3B", secondary: "#EDEDED", onSecondary: "#111111", background: "#0B0B10", onBackground: "#EDEDED", surface: "#17161F", onSurface: "#EDEDED" },
    },
  },
];

const section = (type: WidgetType, changes: Record<string, unknown> = {}): Section => ({ id: newSectionId(type), type, visible: true, content_json: { ...initialContent(type), ...changes } });

/** Sample screens a theme can add. They use only what every website has, so nothing needs choosing first. */
export function sampleScreens(store: boolean): Array<{ slug: string; name: string; sections: Section[] }> {
  const home = store
    ? [
        section("search", { placeholder: "Search products..." }),
        section("categories", { heading: "Shop by category", category_type: "parent_category", view: "list", list_view_type: "horizontal", no_of_items: 10 }),
        section("products", { heading: "New arrivals", category_type: "latest_products", view: "list", list_view_type: "horizontal", count: 10 }),
        section("products", { heading: "Featured", category_type: "featured_products", view: "grid", columns: 2, count: 6 }),
        section("products", { heading: "On sale", category_type: "discounted_products", view: "list", list_view_type: "horizontal", count: 10 }),
        section("blog", { heading: "From our blog", blog_type: "latest", no_of_blog: 5 }),
      ]
    : [section("text_block", { text: "Welcome!", size: 26, weight: "bold" }), section("blog", { heading: "Latest posts", blog_type: "latest", no_of_blog: 6, view: "list" }), section("faq", { faq_type: "all_faqs", title: "Questions", no_of_faqs: 5 })];
  return [{ slug: "home", name: "Home", sections: home }];
}
