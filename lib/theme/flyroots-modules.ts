import "server-only";
import { toSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { cleanModuleLayout } from "@/lib/modules/clean";
import { MIME_CHOICES, isSlugSource, mergeListColumns, type ModuleColumn, type ModuleField, type ModuleOption } from "@/lib/modules/fields";
import { toModuleInfo } from "@/lib/modules/load";
import { cleanRecordInput } from "@/lib/modules/values";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { FLYROOTS_TOUR_PACKAGES } from "./flyroots-packages-data";

interface ModuleSeedSpec {
  name: string;
  slug: string;
  icon: string;
  slugKey: string;
  publicPage?: boolean;
  sitemap?: boolean;
  layout: ModuleColumn[];
  records: Array<{ status?: "active" | "inactive"; values: Record<string, unknown> }>;
}

const mkField = (
  id: string,
  type: ModuleField["type"],
  label: string,
  name: string,
  extra: Partial<ModuleField> = {},
): ModuleField => ({
  id,
  type,
  label,
  name,
  description: extra.description ?? "",
  class_name: "",
  html_id: "",
  default_value: extra.default_value ?? "",
  required: extra.required ?? false,
  show_column: extra.show_column ?? false,
  enable_search: extra.enable_search ?? false,
  ...extra,
});

const txt = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "input", label, name, { input_type: "text", max_digits: 10, allow_negative: false, ...extra });

const num = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "input", label, name, { input_type: "number", max_digits: 10, allow_negative: false, ...extra });

const area = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "textarea", label, name, extra);

const html = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "ckeditor", label, name, { show_column: false, ...extra });

const img = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "attachment", label, name, {
    attachment_type: "image",
    max_size_kb: 2048,
    mime_types: [...MIME_CHOICES.image],
    ...extra,
  });

const sel = (id: string, label: string, name: string, options: ModuleOption[], extra: Partial<ModuleField> = {}) =>
  mkField(id, "dropdown", label, name, { dropdown_type: "custom", multiple: false, options, ...extra });

const tog = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "switch", label, name, { required: false, enable_search: false, ...extra });

const col = (id: string, size: number, sections: Array<{ id: string; title: string; rows: Array<Array<[number, ModuleField]>> }>): ModuleColumn => ({
  id,
  size,
  sections: sections.map((s) => ({
    id: s.id,
    title: s.title,
    rows: s.rows.map((cells, rIdx) => ({
      id: `${s.id}_r${rIdx + 1}`,
      cells: cells.map(([cellSize, field], cIdx) => ({
        id: `${s.id}_r${rIdx + 1}_c${cIdx + 1}`,
        size: cellSize,
        field,
      })),
    })),
  })),
});

const FLYROOTS_MODULES: ModuleSeedSpec[] = [
  {
    name: "Recommended Destinations",
    slug: "recommended-destinations",
    icon: "compass",
    slugKey: "title",
    layout: [
      col("rec_col_main", 8, [
        {
          id: "rec_sec_basic",
          title: "Destination Card",
          rows: [
            [[8, txt("rec_title", "Title", "title", { required: true, show_column: true, enable_search: true })], [4, txt("rec_place", "Finder Place Key", "place", { required: true, show_column: true, enable_search: true })]],
            [[4, txt("rec_country", "Country Label", "country", { required: true, show_column: true, enable_search: true })], [4, txt("rec_rating", "Rating", "rating", { required: true, show_column: true, default_value: "4.8" })], [4, num("rec_order", "Sort Order", "sort_order", { default_value: "1" })]],
            [[12, area("rec_desc", "Short Description", "description", { required: true, enable_search: true })]],
          ],
        },
      ]),
      col("rec_col_media", 4, [
        {
          id: "rec_sec_media",
          title: "Visuals & Colours",
          rows: [
            [[12, img("rec_img", "Card Image", "image", { show_column: true })]],
            [[12, txt("rec_img_url", "Theme / Fallback Image Path", "image_url")]],
            [[12, txt("rec_flag", "Flag Image URL", "flag_url")]],
            [[6, txt("rec_t1", "Tint Start", "tint_start", { default_value: "#2f6b3a" })], [6, txt("rec_t2", "Tint End", "tint_end", { default_value: "#0f2a17" })]],
            [[12, txt("rec_img_style", "Image Position Style", "image_style")]],
          ],
        },
      ]),
    ],
    records: [
      { values: { title: "Kazbegi Mountain Escape", place: "Georgia", country: "Georgia", flag_url: "https://flagcdn.com/w40/ge.png", rating: "4.8", description: "Green Caucasus valleys, a day in the mountains and a feast of wine and local dishes.", image_url: "assets/images/georgia-bg.jpg", tint_start: "#2f6b3a", tint_end: "#0f2a17", image_style: "background-position:center 30%", sort_order: 1 } },
      { values: { title: "Hilltop Monastery & Village Tour", place: "Georgia", country: "Georgia", flag_url: "https://flagcdn.com/w40/ge.png", rating: "4.7", description: "Explore an ancient hilltop monastery and admire vibrant traditional architecture.", image_url: "assets/images/hilltop.webp", tint_start: "#8fb8d8", tint_end: "#dbe8ef", image_style: "background-size:130% auto;background-position:50% 100%;background-repeat:no-repeat", sort_order: 2 } },
      { values: { title: "Desert Safari & Skyline Nights", place: "Dubai", country: "UAE", flag_url: "https://flagcdn.com/w40/ae.png", rating: "4.6", description: "Dune bashing, camel rides and an evening of dinner under the Dubai skyline.", image_url: "assets/images/places/dubai.jpg", tint_start: "#d98c2b", tint_end: "#6b2f12", image_style: "", sort_order: 3 } },
      { values: { title: "Gulmarg Snow Valley Trip", place: "Kashmir", country: "India", flag_url: "https://flagcdn.com/w40/in.png", rating: "4.7", description: "Gondola rides, snow meadows and shikara evenings on Dal Lake.", image_url: "assets/images/places/kashmir.jpg", tint_start: "#6aa0d0", tint_end: "#1d3b63", image_style: "", sort_order: 4 } },
      { values: { title: "Alleppey Houseboat Retreat", place: "Kerala", country: "India", flag_url: "https://flagcdn.com/w40/in.png", rating: "4.5", description: "Slow backwaters, fresh local meals and quiet sunsets on the water.", image_url: "assets/images/places/kerala.jpg", tint_start: "#3f9a52", tint_end: "#134a2b", image_style: "", sort_order: 5 } },
      { values: { title: "Phuket Island Hopping", place: "Thailand", country: "Thailand", flag_url: "https://flagcdn.com/w40/th.png", rating: "4.5", description: "Clear water, beach days and easy island trips with everything arranged.", image_url: "assets/images/places/phuket.jpg", tint_start: "#1f8a8a", tint_end: "#0b3a52", image_style: "", sort_order: 6 } },
      { values: { title: "Temples & Beach Escape", place: "Bali", country: "Indonesia", flag_url: "https://flagcdn.com/w40/id.png", rating: "4.6", description: "Rice terraces, sea temples and relaxed beach evenings in Bali.", image_url: "assets/images/places/bali-temple.jpg", tint_start: "#4aa36b", tint_end: "#12462f", image_style: "", sort_order: 7 } },
    ],
  },
  {
    name: "Travellers’ Choice",
    slug: "travellers-choice",
    icon: "geo-alt",
    slugKey: "title",
    layout: [
      col("tc_col_main", 8, [
        {
          id: "tc_sec_basic",
          title: "Most Visited Place",
          rows: [
            [[8, txt("tc_title", "Place Name", "title", { required: true, show_column: true, enable_search: true })], [4, txt("tc_tag", "Badge Tag", "tag", { required: true, show_column: true, default_value: "Adventure" })]],
            [[6, txt("tc_dur", "Duration", "duration", { required: true, show_column: true })], [6, txt("tc_price", "Price Label", "price_label", { required: true, show_column: true })]],
            [[4, txt("tc_price_sub", "Price Note", "price_sub", { default_value: "Onwards" })], [4, txt("tc_link", "Target URL", "link", { default_value: "/packages" })], [4, num("tc_order", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        },
      ]),
      col("tc_col_media", 4, [
        {
          id: "tc_sec_media",
          title: "Visuals",
          rows: [
            [[12, img("tc_img", "Place Image", "image", { show_column: true })]],
            [[12, txt("tc_img_url", "Theme / Fallback Image Path", "image_url")]],
            [[6, txt("tc_t1", "Tint Start", "tint_start", { default_value: "#2f6b3a" })], [6, txt("tc_t2", "Tint End", "tint_end", { default_value: "#0f2a17" })]],
          ],
        },
      ]),
    ],
    records: [
      { values: { title: "Ladakh", tag: "Adventure", price_label: "₹10k – 20k", price_sub: "Onwards", duration: "4 Days & 3 Nights", link: "/packages?q=Ladakh#list", image_url: "assets/images/places/ladakh.jpg", tint_start: "#c9a36b", tint_end: "#3c4f6b", sort_order: 1 } },
      { values: { title: "Mauritius", tag: "Adventure", price_label: "₹10k – 20k", price_sub: "Onwards", duration: "4 Days & 3 Nights", link: "/packages?q=Mauritius#list", image_url: "assets/images/places/mauritius.jpg", tint_start: "#3fc1c9", tint_end: "#0b5f86", sort_order: 2 } },
      { values: { title: "Thailand", tag: "Adventure", price_label: "₹10k – 20k", price_sub: "Onwards", duration: "4 Days & 3 Nights", link: "/packages?q=Thailand#list", image_url: "assets/images/places/thailand.jpg", tint_start: "#e0a43a", tint_end: "#7a2d1c", sort_order: 3 } },
      { values: { title: "Bali, Indonesia", tag: "Adventure", price_label: "₹10k – 20k", price_sub: "Onwards", duration: "4 Days & 3 Nights", link: "/packages?q=Bali#list", image_url: "assets/images/places/bali.jpg", tint_start: "#4aa36b", tint_end: "#12462f", sort_order: 4 } },
    ],
  },
  {
    name: "Lifelong Memories",
    slug: "lifelong-memories",
    icon: "images",
    slugKey: "title",
    layout: [
      col("lm_col_main", 8, [
        {
          id: "lm_sec_basic",
          title: "Travel Moment Card",
          rows: [
            [[6, txt("lm_title", "Destination Title", "title", { required: true, show_column: true, enable_search: true })], [6, txt("lm_caption", "Trip Caption", "caption", { required: true, show_column: true, enable_search: true })]],
            [[8, txt("lm_link", "Package Link URL", "link", { default_value: "/packages" })], [4, num("lm_order", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        },
      ]),
      col("lm_col_media", 4, [
        {
          id: "lm_sec_media",
          title: "Photo",
          rows: [
            [[12, img("lm_img", "Moment Photo", "image", { show_column: true })]],
            [[12, txt("lm_img_url", "Theme / Fallback Image Path", "image_url")]],
          ],
        },
      ]),
    ],
    records: [
      { values: { title: "Ladakh", caption: "6N/7D · From ₹24,999", link: "/packages?q=Ladakh#list", image_url: "assets/images/places/ladakh.jpg", sort_order: 1 } },
      { values: { title: "Kerala", caption: "4N/5D · From ₹15,999", link: "/packages?q=Kerala#list", image_url: "assets/images/places/kerala.jpg", sort_order: 2 } },
      { values: { title: "Bali", caption: "5N/6D · From ₹39,999", link: "/packages?q=Bali#list", image_url: "assets/images/places/bali.jpg", sort_order: 3 } },
      { values: { title: "Goa", caption: "3N/4D · From ₹11,999", link: "/packages?q=Goa#list", image_url: "assets/images/places/goa.jpg", sort_order: 4 } },
      { values: { title: "Manali", caption: "4N/5D · From ₹13,499", link: "/packages?q=Manali#list", image_url: "assets/images/places/manali.jpg", sort_order: 5 } },
      { values: { title: "Andaman", caption: "5N/6D · From ₹27,999", link: "/packages?q=Andaman#list", image_url: "assets/images/places/andaman.jpg", sort_order: 6 } },
      { values: { title: "Dubai", caption: "4N/5D · From ₹44,999", link: "/packages?q=Dubai#list", image_url: "assets/images/places/dubai.jpg", sort_order: 7 } },
      { values: { title: "Kashmir", caption: "5N/6D · From ₹21,999", link: "/packages?q=Kashmir#list", image_url: "assets/images/places/kashmir.jpg", sort_order: 8 } },
      { values: { title: "Thailand", caption: "5N/6D · From ₹34,999", link: "/packages?q=Thailand#list", image_url: "assets/images/places/thailand.jpg", sort_order: 9 } },
      { values: { title: "Shimla", caption: "3N/4D · From ₹10,999", link: "/packages?q=Shimla#list", image_url: "assets/images/places/shimla.jpg", sort_order: 10 } },
      { values: { title: "Mauritius", caption: "6N/7D · From ₹69,999", link: "/packages?q=Mauritius#list", image_url: "assets/images/places/mauritius.jpg", sort_order: 11 } },
      { values: { title: "Kasol", caption: "3N/4D · From ₹9,999", link: "/packages?q=Kasol#list", image_url: "assets/images/places/kasol.jpg", sort_order: 12 } },
      { values: { title: "Phuket", caption: "4N/5D · From ₹32,999", link: "/packages?q=Phuket#list", image_url: "assets/images/places/phuket.jpg", sort_order: 13 } },
      { values: { title: "Mussoorie", caption: "2N/3D · From ₹8,499", link: "/packages?q=Mussoorie#list", image_url: "assets/images/places/mussoorie.jpg", sort_order: 14 } },
      { values: { title: "Ubud, Bali", caption: "4N/5D · From ₹36,999", link: "/packages?q=Ubud#list", image_url: "assets/images/places/bali-temple.jpg", sort_order: 15 } },
      { values: { title: "Maldives", caption: "4N/5D · From ₹74,999", link: "/packages?q=Maldives#list", image_url: "assets/images/places/beach.jpg", sort_order: 16 } },
    ],
  },
  {
    name: "Destinations",
    slug: "destinations",
    icon: "pin-map",
    slugKey: "title",
    publicPage: true,
    sitemap: true,
    layout: [
      col("dst_col_main", 8, [
        {
          id: "dst_sec_basic",
          title: "Destination Details",
          rows: [
            [[6, txt("dst_title", "Destination Name", "title", { required: true, show_column: true, enable_search: true })], [6, txt("dst_loc", "Location Subtitle", "location", { required: true, show_column: true, enable_search: true })]],
            [[4, sel("dst_reg_grp", "Explorer Group", "region_group", [{ key: "himalaya", value: "Himalayas" }, { key: "coast", value: "Coastal India" }, { key: "islands", value: "Islands" }, { key: "asia", value: "Asia & Gulf" }, { key: "europe", value: "Europe" }], { required: true, show_column: true, default_value: "himalaya" })], [4, sel("dst_fnd_grp", "Finder Category", "finder_group", [{ key: "domestic", value: "Domestic" }, { key: "international", value: "International" }], { required: true, show_column: true, default_value: "domestic" })], [4, txt("dst_cities", "Finder Highlights", "finder_cities")]],
            [[4, txt("dst_pkg_cnt", "Package Count Label", "package_count", { show_column: true })], [4, txt("dst_price", "Starting Price Label", "starting_price", { required: true, show_column: true })], [4, txt("dst_price_from", "From Price Copy", "price_from_label")]],
            [[4, txt("dst_best_t", "Best Time", "best_time")], [4, txt("dst_trip", "Ideal Trip", "ideal_trip")], [4, txt("dst_months", "Best Months (1-12 space separated)", "best_months", { default_value: "1 2 3 10 11 12" })]],
            [[12, area("dst_desc", "Overview", "description", { required: true, enable_search: true })]],
            [[12, html("dst_details", "Destination Guide", "details")]],
          ],
        },
      ]),
      col("dst_col_side", 4, [
        {
          id: "dst_sec_media",
          title: "Visuals & Visibility",
          rows: [
            [[12, img("dst_img", "Featured Image", "image", { show_column: true })]],
            [[12, txt("dst_img_url", "Theme / Fallback Image Path", "image_url")]],
            [[6, tog("dst_spot", "Show in Spotlight?", "is_spotlight")], [6, num("dst_order", "Sort Order", "sort_order", { default_value: "1" })]],
            [[12, tog("dst_exp", "Show in Explorer & Month Grid?", "show_in_explorer", { default_value: "yes" })]],
            [[12, txt("dst_cta", "Spotlight Button Text", "cta_label", { default_value: "Explore packages" })]],
            [[12, txt("dst_link", "Packages Link", "link")]],
          ],
        },
      ]),
    ],
    records: [
      { values: { title: "Kashmir", location: "Jammu & Kashmir, India", region_group: "himalaya", finder_group: "domestic", finder_cities: "Srinagar · Gulmarg", package_count: "12 packages", starting_price: "₹14,500", price_from_label: "From ₹14,500", best_time: "Apr – Jun, Sep – Oct, Dec – Jan", ideal_trip: "5N / 6D", best_months: "4 5 6 9 10 12 1", description: "Shikara rides on Dal Lake, snow at Gulmarg and the green meadows of Pahalgam.", details: "<p>Explore Srinagar houseboats, Gondola rides in Gulmarg, and verdant pine valleys in Pahalgam and Sonamarg.</p>", image_url: "assets/images/places/kashmir.jpg", is_spotlight: true, show_in_explorer: true, cta_label: "See Kashmir packages", link: "/packages?q=Kashmir#list", sort_order: 1 } },
      { values: { title: "Dubai", location: "United Arab Emirates", region_group: "asia", finder_group: "international", finder_cities: "UAE", package_count: "9 packages", starting_price: "₹42,000", price_from_label: "From ₹42,000", best_time: "Nov – Mar", ideal_trip: "4N / 5D", best_months: "11 12 1 2 3", description: "Sky-high views from Burj Khalifa, desert safaris and dhow cruises on the Marina.", details: "<p>From Marina dinner cruises and golden desert dunes to Burj Khalifa observatory tickets and curated shopping days.</p>", image_url: "assets/images/places/dubai.jpg", is_spotlight: true, show_in_explorer: true, cta_label: "See Dubai packages", link: "/packages?q=Dubai#list", sort_order: 2 } },
      { values: { title: "Bali", location: "Indonesia", region_group: "islands", finder_group: "international", finder_cities: "Indonesia", package_count: "8 packages", starting_price: "₹45,000", price_from_label: "From ₹45,000", best_time: "Apr – Oct", ideal_trip: "6N / 7D", best_months: "4 5 6 7 8 9 10", description: "Rice terraces, cliff-top temples and pool villas made for honeymooners.", details: "<p>Experience Ubud rice terraces, Uluwatu sunset temples, Nusa Penida beaches, and serene private pool villas.</p>", image_url: "assets/images/places/bali.jpg", is_spotlight: true, show_in_explorer: true, cta_label: "See Bali packages", link: "/packages?q=Bali#list", sort_order: 3 } },
      { values: { title: "Kerala", location: "Kerala, India", region_group: "coast", finder_group: "domestic", finder_cities: "Munnar · Alleppey", package_count: "15 packages", starting_price: "₹12,000", price_from_label: "From ₹12,000", best_time: "Sep – Mar", ideal_trip: "4N / 5D", best_months: "9 10 11 12 1 2 3", description: "Misty tea hills in Munnar and a slow night on an Alleppey houseboat.", details: "<p>Unwind through emerald tea gardens, Periyar wildlife lakes, and tranquil Alleppey backwater houseboats.</p>", image_url: "assets/images/places/kerala.jpg", is_spotlight: true, show_in_explorer: true, cta_label: "See Kerala packages", link: "/packages?q=Kerala#list", sort_order: 4 } },
      { values: { title: "Georgia", location: "Tbilisi & Caucasus", region_group: "europe", finder_group: "international", finder_cities: "Tbilisi · Kazbegi", package_count: "5 packages", starting_price: "₹55,000", price_from_label: "From ₹55,000", best_time: "May – Oct, Dec – Feb", ideal_trip: "5N / 6D", best_months: "5 6 7 8 9 10 12 1 2", description: "Old Tbilisi, hilltop monasteries under the Caucasus and snow at Gudauri.", details: "<p>Discover cobblestoned Old Tbilisi, Kakheti wine valleys, ancient mountain monasteries in Kazbegi, and alpine views in Gudauri.</p>", image_url: "assets/images/georgia-bg.jpg", is_spotlight: true, show_in_explorer: true, cta_label: "See Georgia packages", link: "/packages?q=Georgia#list", sort_order: 5 } },
      { values: { title: "Ladakh", location: "Ladakh, India", region_group: "himalaya", finder_group: "domestic", finder_cities: "Leh", package_count: "7 packages", starting_price: "₹18,000", price_from_label: "From ₹18,000", best_time: "May – Sep", ideal_trip: "6N / 7D", best_months: "5 6 7 8 9", description: "High passes, Pangong lake and quiet monasteries on the roof of India.", image_url: "assets/images/places/ladakh.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Ladakh packages", link: "/packages?q=Ladakh#list", sort_order: 6 } },
      { values: { title: "Manali", location: "Himachal Pradesh, India", region_group: "himalaya", finder_group: "domestic", finder_cities: "Himachal Pradesh", package_count: "14 packages", starting_price: "₹10,000", price_from_label: "From ₹10,000", best_time: "Mar – Jun, Oct, Dec – Jan", ideal_trip: "5N / 6D", best_months: "3 4 5 6 10 12 1", description: "Snow at Solang, the Atal tunnel and cosy cafés in old Manali.", image_url: "assets/images/places/manali.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Manali packages", link: "/packages?q=Manali#list", sort_order: 7 } },
      { values: { title: "Goa", location: "Goa, India", region_group: "coast", finder_group: "domestic", finder_cities: "North & South Goa", package_count: "11 packages", starting_price: "₹8,500", price_from_label: "From ₹8,500", best_time: "Nov – Mar", ideal_trip: "3N / 4D", best_months: "11 12 1 2 3", description: "Beaches, sunsets and old Portuguese churches, all in one short trip.", image_url: "assets/images/places/goa.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Goa packages", link: "/packages?q=Goa#list", sort_order: 8 } },
      { values: { title: "Andaman", location: "Andaman & Nicobar, India", region_group: "islands", finder_group: "domestic", finder_cities: "Port Blair · Havelock", package_count: "6 packages", starting_price: "₹22,000", price_from_label: "From ₹22,000", best_time: "Nov – May", ideal_trip: "5N / 6D", best_months: "11 12 1 2 3 4 5", description: "Clear water, coral reefs and the white sand of Radhanagar beach.", image_url: "assets/images/places/andaman.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Andaman packages", link: "/packages?q=Andaman#list", sort_order: 9 } },
      { values: { title: "Thailand", location: "Bangkok & Pattaya", region_group: "asia", finder_group: "international", finder_cities: "Bangkok · Phuket", package_count: "10 packages", starting_price: "₹34,000", price_from_label: "From ₹34,000", best_time: "Nov – Mar", ideal_trip: "5N / 6D", best_months: "11 12 1 2 3", description: "Golden temples, floating markets and island trips from Pattaya.", image_url: "assets/images/places/thailand.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Thailand packages", link: "/packages?q=Thailand#list", sort_order: 10 } },
      { values: { title: "Phuket", location: "Phuket & Krabi, Thailand", region_group: "islands", finder_group: "international", finder_cities: "Phuket · Krabi", package_count: "6 packages", starting_price: "₹38,000", price_from_label: "From ₹38,000", best_time: "Nov – Apr", ideal_trip: "5N / 6D", best_months: "11 12 1 2 3 4", description: "Island hopping to Phi Phi and lazy days under Krabi’s limestone cliffs.", image_url: "assets/images/places/phuket.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Phuket packages", link: "/packages?q=Phuket#list", sort_order: 11 } },
      { values: { title: "Mauritius", location: "Indian Ocean", region_group: "islands", finder_group: "international", finder_cities: "Port Louis · Grand Baie", package_count: "4 packages", starting_price: "₹68,000", price_from_label: "From ₹68,000", best_time: "May – Dec", ideal_trip: "6N / 7D", best_months: "5 6 7 8 9 10 11 12", description: "Turquoise lagoons, catamaran days and the seven-coloured earth.", image_url: "assets/images/places/mauritius.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Mauritius packages", link: "/packages?q=Mauritius#list", sort_order: 12 } },
      { values: { title: "Italy", location: "Rome · Florence · Venice", region_group: "europe", finder_group: "international", finder_cities: "Rome · Venice", package_count: "3 packages", starting_price: "₹1,45,000", price_from_label: "From ₹1,45,000", best_time: "Apr – Jun, Sep – Oct", ideal_trip: "7N / 8D", best_months: "4 5 6 9 10", description: "The Colosseum, Tuscan hills and a gondola ride through Venice.", image_url: "assets/images/Italy-bg.jpeg", is_spotlight: false, show_in_explorer: true, cta_label: "See Italy packages", link: "/packages?q=Italy#list", sort_order: 13 } },
      { values: { title: "Shimla", location: "Himachal Pradesh, India", region_group: "himalaya", finder_group: "domestic", finder_cities: "Kufri · Mall Road", package_count: "9 packages", starting_price: "₹6,000", price_from_label: "From ₹6,000", best_time: "Mar – Jun, Dec – Jan", ideal_trip: "3N / 4D", best_months: "3 4 5 6 12 1", description: "The Mall Road, the toy train and apple orchards around Kufri.", image_url: "assets/images/places/shimla.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Shimla packages", link: "/packages?q=Shimla#list", sort_order: 14 } },
      { values: { title: "Kasol", location: "Himachal Pradesh, India", region_group: "himalaya", finder_group: "domestic", finder_cities: "Parvati Valley", package_count: "5 packages", starting_price: "₹4,000", price_from_label: "From ₹4,000", best_time: "Mar – Jun, Sep – Oct", ideal_trip: "3N / 4D", best_months: "3 4 5 6 9 10", description: "Riverside camps in the Parvati valley and the trek to Kheerganga.", image_url: "assets/images/places/kasol.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Kasol packages", link: "/packages?q=Kasol#list", sort_order: 15 } },
      { values: { title: "Mussoorie", location: "Uttarakhand, India", region_group: "himalaya", finder_group: "domestic", finder_cities: "Kempty Falls · Gun Hill", package_count: "6 packages", starting_price: "₹4,000", price_from_label: "From ₹4,000", best_time: "Mar – Jun, Oct – Nov", ideal_trip: "2N / 3D", best_months: "3 4 5 6 10 11", description: "A quick hill escape with Kempty falls and misty mountain walks.", image_url: "assets/images/places/mussoorie.jpg", is_spotlight: false, show_in_explorer: true, cta_label: "See Mussoorie packages", link: "/packages?q=Mussoorie#list", sort_order: 16 } },
      { values: { title: "Singapore", location: "Singapore", region_group: "asia", finder_group: "international", finder_cities: "Singapore", package_count: "4 packages", starting_price: "₹48,000", price_from_label: "From ₹48,000", best_time: "Feb – Aug", ideal_trip: "4N / 5D", best_months: "2 3 4 5 6 7 8", description: "Gardens by the Bay, Sentosa Island, Marina Bay Sands and Universal Studios.", image_url: "assets/images/places/beach.jpg", is_spotlight: false, show_in_explorer: false, cta_label: "See Singapore packages", link: "/packages?q=Singapore#list", sort_order: 17 } },
      { values: { title: "Maldives", location: "Malé, Maldives", region_group: "islands", finder_group: "international", finder_cities: "Malé", package_count: "5 packages", starting_price: "₹74,000", price_from_label: "From ₹74,000", best_time: "Nov – Apr", ideal_trip: "4N / 5D", best_months: "11 12 1 2 3 4", description: "Overwater villas, crystal lagoons and sunset dhoni cruises in the Indian Ocean.", image_url: "assets/images/places/beach.jpg", is_spotlight: false, show_in_explorer: false, cta_label: "See Maldives packages", link: "/packages?q=Maldives#list", sort_order: 18 } },
    ],
  },
  {
    name: "Tour Packages",
    slug: "tour-packages",
    icon: "suitcase-lg",
    slugKey: "title",
    publicPage: true,
    sitemap: true,
    layout: [
      col("pkg_col_main", 8, [
        {
          id: "pkg_sec_basic",
          title: "Package Information",
          rows: [
            [[4, txt("pkg_title", "Package Title", "title", { required: true, show_column: true, enable_search: true })], [4, txt("pkg_sub", "Hero Subtitle", "subtitle", { enable_search: true })], [4, txt("pkg_loc", "Route / Destinations", "location", { required: true, show_column: true, enable_search: true })]],
            [[4, sel("pkg_reg", "Region", "region", [{ key: "india", value: "India" }, { key: "intl", value: "International" }], { required: true, show_column: true, default_value: "india" })], [4, txt("pkg_dur", "Duration Label", "duration", { required: true, show_column: true })], [4, num("pkg_nights", "Nights", "nights", { required: true, default_value: "4" })]],
            [[6, txt("pkg_themes", "Themes (space separated)", "themes", { default_value: "mountain family" })], [6, txt("pkg_badge", "Highlight Badge", "badge", { show_column: true })]],
            [[6, txt("pkg_over_title", "Overview Section Heading", "overview_title")], [6, txt("pkg_rate", "Rating", "rating", { default_value: "4.8" })]],
            [[12, area("pkg_desc", "Overview Description", "description", { required: true, enable_search: true })]],
            [[12, area("pkg_high", "Trip Highlights (one per line)", "highlights")]],
          ],
        },
        {
          id: "pkg_sec_facts",
          title: "Quick Facts & Itinerary",
          rows: [
            [[3, txt("pkg_best_time", "Best Time", "best_time", { default_value: "Year-round" })], [3, txt("pkg_group_size", "Group Size", "group_size", { default_value: "2 – 12 people" })], [3, txt("pkg_starts", "Starts From", "starts_from", { default_value: "Kochi / Kozhikode" })], [3, txt("pkg_trans", "Transport", "transport", { default_value: "Private cab" })]],
            [[12, area("pkg_itin", "Day-by-Day Itinerary (Title | Details | Tag1; Tag2)", "itinerary")]],
            [[6, area("pkg_inc", "Included (one per line)", "inclusions")], [6, area("pkg_exc", "Not Included (one per line)", "exclusions")]],
          ],
        },
        {
          id: "pkg_sec_stays",
          title: "Hotels, FAQs & Reviews",
          rows: [
            [[12, area("pkg_hotels", "Hotels (Nights | Name | Place | Stars)", "hotels")]],
            [[12, txt("pkg_hotel_note", "Hotels Upgrade Note", "hotel_note")]],
            [[12, area("pkg_carry", "Things to Carry (one per line)", "things_to_carry")]],
            [[12, area("pkg_faqs", "FAQs (Question | Answer per line)", "faqs")]],
            [[12, area("pkg_revs", "Guest Reviews (Initials | Name | Meta | Stars | Comment)", "reviews")]],
            [[12, html("pkg_details", "Extra Notes (Rich Text)", "details")]],
          ],
        },
      ]),
      col("pkg_col_side", 4, [
        {
          id: "pkg_sec_media",
          title: "Pricing, Media & Ranking",
          rows: [
            [[6, txt("pkg_price_lbl", "Starting Price", "price_display", { required: true, show_column: true })], [6, num("pkg_price", "Price Number", "price_number", { required: true, default_value: "12000" })]],
            [[6, txt("pkg_orig", "Original Price", "original_price")], [6, txt("pkg_disc", "Discount Badge", "discount_badge", { default_value: "Save 15%" })]],
            [[6, txt("pkg_pnote", "Price Note", "price_note", { default_value: "per person, twin sharing" })], [6, txt("pkg_revcnt", "Review Count Label", "review_count", { default_value: "120 reviews" })]],
            [[12, img("pkg_img", "Main Hero Photo", "image", { show_column: true })]],
            [[12, txt("pkg_img_url", "Theme / Fallback Image Path", "image_url")]],
            [[12, mkField("pkg_gal", "attachment", "Gallery Photos", "gallery", { attachment_type: "images", max_size_kb: 2048, mime_types: [...MIME_CHOICES.images] })]],
            [[12, area("pkg_gal_urls", "Gallery Fallback Paths (path | caption)", "gallery_urls")]],
            [[6, txt("pkg_t1", "Tint Start", "tint_start", { default_value: "#2f6b3a" })], [6, txt("pkg_t2", "Tint End", "tint_end", { default_value: "#0f2a17" })]],
            [[6, num("pkg_pop", "Popularity Score", "popularity", { default_value: "90" })], [6, num("pkg_order", "Sort Order", "sort_order", { default_value: "1" })]],
            [[12, txt("pkg_link", "Detail URL Override (optional)", "link")]],
          ],
        },
      ]),
    ],
    records: FLYROOTS_TOUR_PACKAGES,
  },
  {
    name: "Flight Routes",
    slug: "flight-routes",
    icon: "airplane",
    slugKey: "title",
    layout: [
      col("fr_col_main", 12, [
        {
          id: "fr_sec_basic",
          title: "Flight Route Ticket",
          rows: [
            [[4, txt("fr_title", "Route Label", "title", { required: true, show_column: true, enable_search: true })], [4, txt("fr_from", "From Airport Code", "from_code", { required: true, show_column: true })], [4, txt("fr_to", "To Airport Code", "to_code", { required: true, show_column: true })]],
            [[4, txt("fr_route_to", "Form Fill Destination", "route_to", { required: true })], [4, txt("fr_meta", "Duration & Airlines Info", "meta", { required: true, show_column: true })], [4, txt("fr_price", "Starting Fare", "price_display", { required: true, show_column: true })]],
            [[4, num("fr_order", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        },
      ]),
    ],
    records: [
      { values: { title: "Kochi to Dubai", from_code: "COK", to_code: "DXB", route_to: "Dubai (DXB)", meta: "Direct · 4h 05m · 6 airlines", price_display: "₹9,800", sort_order: 1 } },
      { values: { title: "Kochi to Srinagar", from_code: "COK", to_code: "SXR", route_to: "Srinagar (SXR)", meta: "1 stop · 7h 30m · 3 airlines", price_display: "₹7,900", sort_order: 2 } },
      { values: { title: "Kochi to Bangkok", from_code: "COK", to_code: "BKK", route_to: "Bangkok (BKK)", meta: "Direct · 4h 10m · 2 airlines", price_display: "₹11,200", sort_order: 3 } },
      { values: { title: "Kozhikode to Goa", from_code: "CCJ", to_code: "GOX", route_to: "Goa (GOX)", meta: "Direct · 1h 15m · 2 airlines", price_display: "₹3,600", sort_order: 4 } },
      { values: { title: "Kochi to Bali", from_code: "COK", to_code: "DPS", route_to: "Bali (DPS)", meta: "1 stop · 9h 40m · 3 airlines", price_display: "₹18,500", sort_order: 5 } },
      { values: { title: "Thiruvananthapuram to Delhi", from_code: "TRV", to_code: "DEL", route_to: "Delhi (DEL)", meta: "Direct · 3h 20m · 4 airlines", price_display: "₹5,400", sort_order: 6 } },
    ],
  },
  {
    name: "Hotel Stays",
    slug: "hotel-stays",
    icon: "building",
    slugKey: "title",
    layout: [
      col("hs_col_main", 8, [
        {
          id: "hs_sec_basic",
          title: "Hotel Details",
          rows: [
            [[6, txt("hs_title", "Stay Title", "title", { required: true, show_column: true, enable_search: true })], [6, txt("hs_loc", "Location", "location", { required: true, show_column: true, enable_search: true })]],
            [[4, txt("hs_price", "Price Per Night", "price_display", { required: true, show_column: true })], [4, txt("hs_note", "Featured Badge Text", "featured_note")], [4, num("hs_order", "Sort Order", "sort_order", { default_value: "1" })]],
            [[12, area("hs_highlights", "Highlights (one per line)", "highlights")]],
          ],
        },
      ]),
      col("hs_col_media", 4, [
        {
          id: "hs_sec_media",
          title: "Photo",
          rows: [
            [[12, img("hs_img", "Hotel Photo", "image", { show_column: true })]],
            [[12, txt("hs_img_url", "Theme / Fallback Image Path", "image_url")]],
          ],
        },
      ]),
    ],
    records: [
      { values: { title: "Premium houseboat on the backwaters", location: "Alleppey, Kerala", price_display: "₹8,500", featured_note: "Checked by us", highlights: "Private sun deck\nAll meals on board\nNight anchored on the lake", image_url: "assets/images/places/kerala.jpg", sort_order: 1 } },
      { values: { title: "4★ near the metro", location: "Dubai Marina", price_display: "₹6,900", featured_note: "", highlights: "", image_url: "assets/images/places/dubai.jpg", sort_order: 2 } },
      { values: { title: "Deluxe houseboat", location: "Dal Lake, Srinagar", price_display: "₹5,500", featured_note: "", highlights: "", image_url: "assets/images/places/kashmir.jpg", sort_order: 3 } },
      { values: { title: "Pool villa, 3 min to the beach", location: "Candolim, Goa", price_display: "₹3,800", featured_note: "", highlights: "", image_url: "assets/images/places/goa.jpg", sort_order: 4 } },
      { values: { title: "Jungle villa with private pool", location: "Ubud, Bali", price_display: "₹7,400", featured_note: "", highlights: "", image_url: "assets/images/places/bali.jpg", sort_order: 5 } },
    ],
  },
];

async function freeSlug(moduleId: string, title: string): Promise<string> {
  const root = toSlug(title) || "record";
  for (let i = 0; i < 200; i++) {
    const candidate = i === 0 ? root : `${root}-${i}`;
    if (!(await ModuleRecord.exists({ module: moduleId, slug: candidate }))) return candidate;
  }
  return `${root}-${Date.now()}`;
}

/**
 * Ensures every Flyroots dynamic collection exists as a real Module Builder module
 * (`ModuleDef`) with starter `ModuleRecord` rows. Safe to call multiple times: never
 * overwrites existing module layouts or admin-edited records.
 */
export async function seedFlyrootsModules(): Promise<{ modulesCreated: number; recordsCreated: number }> {
  await connectDb();
  let modulesCreated = 0;
  let recordsCreated = 0;

  for (const spec of FLYROOTS_MODULES) {
    let doc = await ModuleDef.findOne({ slug: spec.slug, deleted_at: null });
    const { columns, fields, problems } = cleanModuleLayout(spec.layout);
    if (problems.length > 0) {
      throw new Error(`Invalid module layout for "${spec.slug}": ${problems.join("; ")}`);
    }
    const slugField = fields.find((f) => f.name === spec.slugKey && isSlugSource(f));
    const valueFields = fields.filter((f) => f.type !== "button");

    if (!doc) {
      doc = new ModuleDef({
        name: spec.name,
        slug: spec.slug,
        category: "cms",
        type: "multi_page",
        icon: spec.icon,
        slug_key: slugField ? spec.slugKey : "",
        layout: columns,
        fields,
        list_columns: mergeListColumns([], valueFields, { status: true }),
        status_column: true,
        manage_revision: false,
        soft_delete: true,
        sitemap: spec.sitemap === true && spec.publicPage === true,
        enable_api: false,
        export_to_excel: false,
        public_page: spec.publicPage === true,
      });
      doc.markModified("layout");
      doc.markModified("fields");
      doc.markModified("list_columns");
      await doc.save();
      modulesCreated++;
    } else if (spec.slug === "tour-packages") {
      const existingNames = new Set(((doc.fields ?? []) as Array<{ name?: string }>).map((f) => f.name));
      if (!existingNames.has("itinerary") || !existingNames.has("subtitle") || !existingNames.has("hotels")) {
        doc.set({
          layout: columns,
          fields,
          list_columns: mergeListColumns(
            (doc.list_columns as Array<{ name: string; show: boolean; children: string[] }> | undefined) ?? [],
            valueFields,
            { status: doc.status_column === true },
          ),
        });
        doc.markModified("layout");
        doc.markModified("fields");
        doc.markModified("list_columns");
        await doc.save();
      }
    }

    const info = toModuleInfo(doc.toObject());
    const existingCount = await ModuleRecord.countDocuments({ module: doc._id, deleted_at: null });
    if (existingCount === 0) {
      for (const rec of spec.records) {
        const { data, errors } = await cleanRecordInput(info, rec.values, {});
        if (Object.keys(errors).length > 0) {
          throw new Error(`Invalid seed record for "${spec.slug}": ${Object.values(errors).join("; ")}`);
        }
        const slugSource = info.slugKey ? String(data[info.slugKey] ?? "") : "";
        const slug = await freeSlug(info.id, slugSource);
        await new ModuleRecord({
          module: doc._id,
          slug,
          status: rec.status ?? "active",
          data,
        }).save();
        recordsCreated++;
      }
    } else if (spec.slug === "tour-packages") {
      // Backfill new Kashmir-style detail fields onto starter package records without overwriting user edits.
      const existingRows = await ModuleRecord.find({ module: doc._id, deleted_at: null });
      const bySlug = new Map(existingRows.map((row) => [row.slug, row]));
      for (const rec of spec.records) {
        const targetSlug = toSlug(String(rec.values.title ?? ""));
        const row = bySlug.get(targetSlug);
        if (!row) continue;
        const { data } = await cleanRecordInput(info, rec.values, {});
        const current = { ...((row.data ?? {}) as Record<string, unknown>) };
        let changed = false;
        for (const [k, v] of Object.entries(data)) {
          const curStr = typeof current[k] === "string" ? current[k] : "";
          const brokenSingleLine =
            typeof v === "string" &&
            v.includes("\n") &&
            ["inclusions", "exclusions", "faqs", "reviews"].includes(k) &&
            !curStr.includes("\n");
          if (
            current[k] === undefined ||
            current[k] === "" ||
            brokenSingleLine ||
            (k === "location" && current[k] === "Jammu & Kashmir") ||
            (k === "link" && current[k] === "/package-kashmir")
          ) {
            current[k] = v;
            changed = true;
          }
        }
        if (changed) {
          row.set({ data: current });
          row.markModified("data");
          await row.save();
        }
      }
    }
  }

  return { modulesCreated, recordsCreated };
}
