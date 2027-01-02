import "server-only";
import { toSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { saveSetting } from "@/lib/settings";
import { clearWebsiteCache, siteCached } from "@/lib/site/site-cache";
import { getWebsiteContext } from "@/lib/tenant/context";
import { Setting } from "@/models/Setting";
import { seedFlyrootsModules } from "./flyroots-modules";
import {
  area,
  col,
  createThemeAssetResolver,
  ensureBlogs,
  ensureBrands,
  ensureCategories,
  ensureCustomFieldGroup,
  ensureFaq,
  ensureForm,
  ensureProducts,
  ensureSlider,
  img,
  num,
  seedModulesFromSpecs,
  tog,
  txt,
  type ModuleSeedSpec,
  type ProductSeedInput,
} from "./module-seed-utils";

const SEED_VERSION = 1;
const THEME_SEED_VERSIONS: Record<string, number> = {
  "kodetri-portfolio": 11,
};
const themeSeedVersion = (themeId: string) => THEME_SEED_VERSIONS[themeId] ?? SEED_VERSION;
const inflightSeeds = new Map<string, Promise<void>>();
const seededKey = (themeId: string) => `seeded-theme:${themeId}`;

/* ============================================================================
 * 1. ARUVI SAREE SEEDS (Products + Custom Fields + 6 Module Builder Modules)
 * ========================================================================== */

async function seedAruviSaree(): Promise<void> {
  const resolveAsset = createThemeAssetResolver("aruvi-saree");

  await ensureCustomFieldGroup({
    name: "Saree & Drape Attributes",
    slug: "saree-drape-attributes",
    module: "products",
    fields: [
      { label: "Silk Type / Weave", name: "silk_type", type: "text" },
      { label: "Colour Group", name: "colour_group", type: "text" },
      { label: "Hero Subtitle", name: "hero_subtitle", type: "text" },
      { label: "Warp Color (Hex)", name: "warp_color", type: "text" },
      { label: "Weft Color (Hex)", name: "weft_color", type: "text" },
      { label: "Border Color (Hex)", name: "border_color", type: "text" },
      { label: "Zari Color (Hex)", name: "zari_color", type: "text" },
      { label: "Motif Pattern", name: "motif", type: "text" },
      { label: "Swatch Gradient CSS", name: "swatch_bg", type: "text" },
      { label: "Catalog Card Gradient", name: "card_bg", type: "text" },
      { label: "Catalog Card Footer Color", name: "card_bottom", type: "text" },
      { label: "Image Filter CSS", name: "image_filter", type: "text" },
      { label: "Available Sizes (comma separated)", name: "sizes", type: "text" },
      { label: "Show in Hero Silk Stage (true/false)", name: "is_hero_silk", type: "text" },
      { label: "Show in Forever Sarees Wheel (true/false)", name: "is_forever_saree", type: "text" },
      { label: "Show in Rack Rail (true/false)", name: "is_rack_piece", type: "text" },
      { label: "Silk Texture Swatch Image", name: "silk_texture_image", type: "file", fileReturnType: "url" },
      { label: "Soft Blur Model Image", name: "soft_model_image", type: "file", fileReturnType: "url" },
      { label: "Hanger Rack Image", name: "rack_image", type: "file", fileReturnType: "url" },
      { label: "Try-the-Look Title", name: "look_name", type: "text" },
      { label: "Blouse Name", name: "blouse_name", type: "text" },
      { label: "Blouse Price", name: "blouse_price", type: "number" },
      { label: "Blouse Piece Image", name: "blouse_image", type: "file", fileReturnType: "url" },
      { label: "Choker Name", name: "choker_name", type: "text" },
      { label: "Choker Price", name: "choker_price", type: "number" },
      { label: "Choker Image", name: "choker_image", type: "file", fileReturnType: "url" },
      { label: "Jhumka / Earrings Name", name: "jhumka_name", type: "text" },
      { label: "Jhumka / Earrings Price", name: "jhumka_price", type: "number" },
      { label: "Jhumka / Earrings Image", name: "jhumka_image", type: "file", fileReturnType: "url" },
      { label: "Bangles Name", name: "bangles_name", type: "text" },
      { label: "Bangles Price", name: "bangles_price", type: "number" },
      { label: "Bangles Image", name: "bangles_image", type: "file", fileReturnType: "url" },
      { label: "Ottiyanam / Belt Name", name: "belt_name", type: "text" },
      { label: "Ottiyanam / Belt Price", name: "belt_price", type: "number" },
      { label: "Ottiyanam / Belt Image", name: "belt_image", type: "file", fileReturnType: "url" },
      { label: "Look Zoom & Filter Config JSON", name: "look_anchors_json", type: "textarea" },
    ],
  });

  const { bySlug } = await ensureCategories("product", [
    { name: "Hero Silks", slug: "hero-silks", isFeatured: true, imagePath: "assets/models/model-magenta.webp" },
    { name: "Forever Sarees", slug: "forever-sarees", isFeatured: true, imagePath: "assets/models/model-crimson.webp" },
    { name: "Silk Sarees", slug: "silk-sarees", isFeatured: true, imagePath: "assets/rack/rack-magenta.webp" },
    { name: "Half Sarees", slug: "half-sarees", isFeatured: true, imagePath: "assets/rack/rack-crimson.webp" },
    { name: "Full-Sleeve Blouses", slug: "full-blouses", imagePath: "assets/rack/rack-blouse-crimson.webp" },
    { name: "Half-Sleeve Blouses", slug: "half-blouses", imagePath: "assets/rack/rack-blouse.webp" },
    { name: "Checked Sarees", slug: "checked-sarees", imagePath: "assets/rack/rack-checks.webp" },
    { name: "Zari & Brocade", slug: "zari-brocade", imagePath: "assets/rack/rack-gold.webp" },
    { name: "Kanjivaram", slug: "kanjivaram", isFeatured: true, imagePath: "assets/silks/silk-magenta.webp" },
    { name: "Banarasi & Paithani", slug: "banarasi-paithani", imagePath: "assets/silks/silk-violet.webp" },
    { name: "Bridal", slug: "bridal", imagePath: "assets/models/model-crimson.webp" },
    { name: "Soft Silk", slug: "soft-silk", imagePath: "assets/silks/silk-teal.webp" },
    { name: "Georgette", slug: "georgette", imagePath: "assets/models/model-ivory.webp" },
    { name: "Cotton", slug: "cotton", imagePath: "assets/models/model-marigold.webp" },
  ], resolveAsset);

  const heroSilksAndLooks: ProductSeedInput[] = [
    {
      name: "Magenta Shot Silk",
      slug: "magenta-shot",
      price: 29800,
      shortDescription: "Shot silk, magenta on violet",
      description: "Handwoven Kanchipuram shot silk woven with magenta warp over deep violet weft and pure zari.",
      featured: true,
      categorySlugs: ["hero-silks", "kanjivaram", "silk-sarees"],
      imagePath: "assets/models/model-magenta.webp",
      customFields: {
        is_hero_silk: "true",
        hero_subtitle: "Shot silk, magenta on violet",
        silk_type: "Kanjivaram",
        colour_group: "Magenta & Plum",
        warp_color: "#b0186a",
        weft_color: "#53187a",
        border_color: "#21175e",
        zari_color: "#ebbf5e",
        motif: "paisley",
        swatch_bg: "repeating-linear-gradient(90deg, rgba(255,255,255,0.10) 0 1px, transparent 1px 6px), linear-gradient(135deg, #c9186e 0%, #4d157d 100%)",
        look_name: "Magenta Heritage",
        blouse_name: "Violet Zari Elbow Blouse",
        blouse_price: 4200,
        choker_name: "Kemp Temple Pearl Choker",
        choker_price: 9400,
        jhumka_name: "Peacock Gold Jhumkas",
        jhumka_price: 5200,
        bangles_name: "Ruby & Gold Kada Set",
        bangles_price: 3800,
        belt_name: "Lakshmi Temple Ottiyanam",
        belt_price: 11200,
        look_anchors_json: JSON.stringify({
          order: 2,
          sareeFilter: "hue-rotate(148deg) saturate(1.2)",
          blouseFilter: "hue-rotate(245deg) brightness(0.72) saturate(1.2)",
          chokerFilter: "saturate(1.08)",
          earringsFilter: "saturate(1.08)",
          banglesFilter: "saturate(0.95) brightness(0.96)",
          beltFilter: "none",
          anchors: {
            saree: { x: 0.5, y: 0.62, zoom: 1.9 },
            blouse: { x: 0.45, y: 0.35, zoom: 2.35 },
            choker: { x: 0.48, y: 0.27, zoom: 2.95 },
            earrings: { x: 0.44, y: 0.2, zoom: 3.1 },
            bangles: { x: 0.57, y: 0.48, zoom: 2.6 },
            belt: { x: 0.48, y: 0.47, zoom: 2.7 },
          },
        }),
      },
      customFieldFiles: {
        silk_texture_image: "assets/silks/silk-magenta.webp",
        soft_model_image: "assets/models/soft-magenta.webp",
        blouse_image: "assets/pieces/piece-blouse.webp",
        choker_image: "assets/pieces/piece-choker.webp",
        jhumka_image: "assets/pieces/piece-earrings.webp",
        bangles_image: "assets/pieces/piece-bangles.webp",
        belt_image: "assets/pieces/piece-belt.webp",
      },
    },
    {
      name: "Turquoise Tide",
      slug: "turquoise-tide",
      price: 24600,
      shortDescription: "Kanchipuram with fish pallu",
      featured: true,
      categorySlugs: ["hero-silks", "kanjivaram", "silk-sarees"],
      imagePath: "assets/models/model-turquoise.webp",
      customFields: {
        is_hero_silk: "true",
        hero_subtitle: "Kanchipuram with fish pallu",
        silk_type: "Kanjivaram",
        colour_group: "Blue & Teal",
        warp_color: "#0d9492",
        weft_color: "#054454",
        border_color: "#073f44",
        zari_color: "#e6ba58",
        motif: "peacock",
        swatch_bg: "repeating-linear-gradient(90deg, rgba(230,186,88,0.22) 0 1px, transparent 1px 6px), linear-gradient(135deg, #0d9492 0%, #054454 100%)",
        look_name: "Turquoise Tide",
        blouse_name: "Coral Rose Silk Blouse",
        blouse_price: 3900,
        choker_name: "Coral and Pearl Choker",
        choker_price: 8800,
        jhumka_name: "Coral Jhumka Pair",
        jhumka_price: 4900,
        bangles_name: "Gold and Turquoise Bangles",
        bangles_price: 3400,
        belt_name: "Conch Shell Ottiyanam",
        belt_price: 10400,
        look_anchors_json: JSON.stringify({
          order: 1,
          anchors: {
            saree: { x: 0.5, y: 0.63, zoom: 1.9 },
            blouse: { x: 0.45, y: 0.35, zoom: 2.35 },
            choker: { x: 0.47, y: 0.27, zoom: 2.95 },
            earrings: { x: 0.44, y: 0.21, zoom: 3.15 },
            bangles: { x: 0.58, y: 0.46, zoom: 2.65 },
            belt: { x: 0.47, y: 0.48, zoom: 2.75 },
          },
        }),
      },
      customFieldFiles: {
        silk_texture_image: "assets/silks/silk-teal.webp",
        soft_model_image: "assets/models/soft-turquoise.webp",
        blouse_image: "assets/pieces/piece-blouse.webp",
        choker_image: "assets/pieces/piece-choker.webp",
        jhumka_image: "assets/pieces/piece-earrings.webp",
        bangles_image: "assets/pieces/piece-bangles.webp",
        belt_image: "assets/pieces/piece-belt.webp",
      },
    },
    {
      name: "Arakku Nischayam Silk",
      slug: "kumkum-bridal",
      price: 38700,
      shortDescription: "Pure kumkum red, antique zari",
      featured: true,
      categorySlugs: ["hero-silks", "bridal", "kanjivaram"],
      imagePath: "assets/models/model-crimson.webp",
      customFields: {
        is_hero_silk: "true",
        hero_subtitle: "Pure kumkum red, antique zari",
        silk_type: "Bridal",
        colour_group: "Red & Maroon",
        warp_color: "#a41127",
        weft_color: "#4a0610",
        border_color: "#3b060d",
        zari_color: "#edd06d",
        motif: "lotus",
        swatch_bg: "repeating-linear-gradient(90deg, rgba(242,202,102,0.24) 0 1.5px, transparent 1.5px 6px), linear-gradient(135deg, #b8152d 0%, #4a0610 100%)",
        look_name: "Kumkum Muhurtham",
        blouse_name: "Kumkum Maggam Silk Blouse",
        blouse_price: 5400,
        choker_name: "Manga Mala Gold Choker",
        choker_price: 12800,
        jhumka_name: "Bridal Ruby Jhumka Pair",
        jhumka_price: 6200,
        bangles_name: "Pachai & Gold Bridal Bangles",
        bangles_price: 4200,
        belt_name: "Ashtalakshmi Gold Ottiyanam",
        belt_price: 13600,
        look_anchors_json: JSON.stringify({
          order: 3,
          sareeFilter: "hue-rotate(175deg) brightness(0.86) saturate(1.25)",
          blouseFilter: "hue-rotate(-8deg) brightness(0.82) saturate(1.2)",
          chokerFilter: "saturate(1.1)",
          earringsFilter: "saturate(1.08)",
          banglesFilter: "brightness(0.98)",
          beltFilter: "saturate(1.15)",
          anchors: {
            saree: { x: 0.5, y: 0.62, zoom: 1.9 },
            blouse: { x: 0.47, y: 0.34, zoom: 2.35 },
            choker: { x: 0.48, y: 0.27, zoom: 2.95 },
            earrings: { x: 0.43, y: 0.2, zoom: 3.15 },
            bangles: { x: 0.57, y: 0.47, zoom: 2.65 },
            belt: { x: 0.48, y: 0.49, zoom: 2.75 },
          },
        }),
      },
      customFieldFiles: {
        silk_texture_image: "assets/silks/silk-crimson.webp",
        soft_model_image: "assets/models/soft-crimson.webp",
        blouse_image: "assets/pieces/piece-blouse.webp",
        choker_image: "assets/pieces/piece-choker.webp",
        jhumka_image: "assets/pieces/piece-earrings.webp",
        bangles_image: "assets/pieces/piece-bangles.webp",
        belt_image: "assets/pieces/piece-belt.webp",
      },
    },
    {
      name: "Varanasi Amethyst",
      slug: "royal-banarasi",
      price: 32400,
      shortDescription: "Plum katan silk, kadhua florals",
      featured: true,
      categorySlugs: ["hero-silks", "banarasi-paithani", "silk-sarees"],
      imagePath: "assets/models/model-violet.webp",
      customFields: {
        is_hero_silk: "true",
        hero_subtitle: "Plum katan silk, kadhua florals",
        silk_type: "Banarasi & Paithani",
        colour_group: "Magenta & Plum",
        warp_color: "#751c98",
        weft_color: "#2a0845",
        border_color: "#38094b",
        zari_color: "#e0b355",
        motif: "floral",
        swatch_bg: "repeating-linear-gradient(90deg, rgba(235,198,108,0.22) 0 1px, transparent 1px 5px), linear-gradient(135deg, #8720ad 0%, #2a0845 100%)",
        look_name: "Amethyst Loom",
        blouse_name: "Champagne Brocade Blouse",
        blouse_price: 4600,
        choker_name: "Antique Kundan Choker",
        choker_price: 9600,
        jhumka_name: "Pearl Drop Chandbalis",
        jhumka_price: 5400,
        bangles_name: "Amethyst & Gold Bangles",
        bangles_price: 3600,
        belt_name: "Filigree Zari Kamarbandh",
        belt_price: 9800,
        look_anchors_json: JSON.stringify({
          order: 4,
          sareeFilter: "hue-rotate(115deg) brightness(0.88)",
          blouseFilter: "hue-rotate(36deg) brightness(1.12) saturate(0.55)",
          chokerFilter: "saturate(0.95)",
          earringsFilter: "saturate(0.9)",
          banglesFilter: "brightness(0.95)",
          beltFilter: "saturate(0.95)",
          anchors: {
            saree: { x: 0.5, y: 0.62, zoom: 1.9 },
            blouse: { x: 0.48, y: 0.34, zoom: 2.35 },
            choker: { x: 0.48, y: 0.26, zoom: 2.95 },
            earrings: { x: 0.44, y: 0.2, zoom: 3.1 },
            bangles: { x: 0.59, y: 0.46, zoom: 2.65 },
            belt: { x: 0.49, y: 0.48, zoom: 2.7 },
          },
        }),
      },
      customFieldFiles: {
        silk_texture_image: "assets/silks/silk-violet.webp",
        soft_model_image: "assets/models/soft-violet.webp",
        blouse_image: "assets/pieces/piece-blouse.webp",
        choker_image: "assets/pieces/piece-choker.webp",
        jhumka_image: "assets/pieces/piece-earrings.webp",
        bangles_image: "assets/pieces/piece-bangles.webp",
        belt_image: "assets/pieces/piece-belt.webp",
      },
    },
    {
      name: "Maalai Marigold",
      slug: "marigold-festive",
      price: 26900,
      shortDescription: "Saffron shot silk, lamp border",
      featured: true,
      categorySlugs: ["hero-silks", "kanjivaram", "silk-sarees"],
      imagePath: "assets/models/model-marigold.webp",
      customFields: {
        is_hero_silk: "true",
        hero_subtitle: "Saffron shot silk, lamp border",
        silk_type: "Kanjivaram",
        colour_group: "Orange & Yellow",
        warp_color: "#e87f12",
        weft_color: "#912f07",
        border_color: "#631d05",
        zari_color: "#f5d273",
        motif: "chakram",
        swatch_bg: "repeating-linear-gradient(90deg, rgba(255,228,150,0.34) 0 1.5px, transparent 1.5px 5.5px), linear-gradient(135deg, #f08e16 0%, #912f07 100%)",
        look_name: "Marigold Courtyard",
        blouse_name: "Saffron Temple Border Blouse",
        blouse_price: 3800,
        choker_name: "Kasu Mala Gold Coin Choker",
        choker_price: 10200,
        jhumka_name: "Sunburst Gold Jhumkas",
        jhumka_price: 4700,
        bangles_name: "Amber & Gold Stack",
        bangles_price: 3200,
        belt_name: "Lotus Temple Waist Belt",
        belt_price: 9900,
        look_anchors_json: JSON.stringify({
          order: 5,
          sareeFilter: "hue-rotate(-140deg) brightness(1.06) saturate(1.25)",
          blouseFilter: "hue-rotate(25deg) brightness(1.02) saturate(1.2)",
          chokerFilter: "saturate(1.1)",
          banglesFilter: "brightness(1.02)",
          anchors: {
            saree: { x: 0.5, y: 0.62, zoom: 1.9 },
            blouse: { x: 0.47, y: 0.34, zoom: 2.35 },
            choker: { x: 0.48, y: 0.27, zoom: 2.95 },
            earrings: { x: 0.43, y: 0.21, zoom: 3.15 },
            bangles: { x: 0.58, y: 0.46, zoom: 2.65 },
            belt: { x: 0.48, y: 0.48, zoom: 2.75 },
          },
        }),
      },
      customFieldFiles: {
        silk_texture_image: "assets/silks/silk-marigold.webp",
        soft_model_image: "assets/models/soft-marigold.webp",
        blouse_image: "assets/pieces/piece-blouse.webp",
        choker_image: "assets/pieces/piece-choker.webp",
        jhumka_image: "assets/pieces/piece-earrings.webp",
        bangles_image: "assets/pieces/piece-bangles.webp",
        belt_image: "assets/pieces/piece-belt.webp",
      },
    },
    {
      name: "Maragatham Pattu",
      slug: "emerald-temple",
      price: 28500,
      shortDescription: "Forest emerald with rudraksha zari",
      featured: true,
      categorySlugs: ["hero-silks", "kanjivaram", "silk-sarees"],
      imagePath: "assets/models/model-emerald.webp",
      customFields: {
        is_hero_silk: "true",
        hero_subtitle: "Forest emerald with rudraksha zari",
        silk_type: "Kanjivaram",
        colour_group: "Green",
        warp_color: "#0d7e4a",
        weft_color: "#053b23",
        border_color: "#4f101d",
        zari_color: "#e5b856",
        motif: "rudraksha",
        swatch_bg: "repeating-linear-gradient(90deg, rgba(230,186,88,0.24) 0 1.5px, transparent 1.5px 6px), linear-gradient(135deg, #0f8e53 0%, #053b23 100%)",
        look_name: "Maragatham Grove",
        blouse_name: "Arakku Maroon Zari Blouse",
        blouse_price: 4100,
        choker_name: "Emerald Kemp Choker",
        choker_price: 10800,
        jhumka_name: "Temple Bell Jhumkas",
        jhumka_price: 5100,
        bangles_name: "Pachai Glass & Gold Bangles",
        bangles_price: 3500,
        belt_name: "Mayil Peacock Ottiyanam",
        belt_price: 10900,
        look_anchors_json: JSON.stringify({
          order: 6,
          sareeFilter: "hue-rotate(-48deg) brightness(0.92) saturate(1.15)",
          blouseFilter: "hue-rotate(-12deg) brightness(0.74) saturate(1.1)",
          chokerFilter: "saturate(1.05)",
          banglesFilter: "saturate(1.05)",
          anchors: {
            saree: { x: 0.5, y: 0.62, zoom: 1.9 },
            blouse: { x: 0.47, y: 0.34, zoom: 2.35 },
            choker: { x: 0.48, y: 0.27, zoom: 2.95 },
            earrings: { x: 0.44, y: 0.2, zoom: 3.1 },
            bangles: { x: 0.57, y: 0.47, zoom: 2.65 },
            belt: { x: 0.48, y: 0.48, zoom: 2.75 },
          },
        }),
      },
      customFieldFiles: {
        silk_texture_image: "assets/silks/silk-emerald.webp",
        soft_model_image: "assets/models/soft-emerald.webp",
        blouse_image: "assets/pieces/piece-blouse.webp",
        choker_image: "assets/pieces/piece-choker.webp",
        jhumka_image: "assets/pieces/piece-earrings.webp",
        bangles_image: "assets/pieces/piece-bangles.webp",
        belt_image: "assets/pieces/piece-belt.webp",
      },
    },
    {
      name: "Sandhanam Tissue",
      slug: "ivory-tissue",
      price: 22900,
      shortDescription: "Ivory gold organza, hand-woven pallu",
      featured: true,
      categorySlugs: ["hero-silks", "soft-silk", "silk-sarees"],
      imagePath: "assets/models/model-ivory.webp",
      customFields: {
        is_hero_silk: "true",
        hero_subtitle: "Ivory gold organza, hand-woven pallu",
        silk_type: "Soft Silk",
        colour_group: "Gold & Ivory",
        warp_color: "#efe3cb",
        weft_color: "#bfa678",
        border_color: "#8f7242",
        zari_color: "#f6d87e",
        motif: "butti",
        swatch_bg: "repeating-linear-gradient(90deg, rgba(168,128,48,0.22) 0 1.5px, transparent 1.5px 6px), linear-gradient(135deg, #f5ecda 0%, #bfa678 100%)",
        look_name: "Sandhanam Light",
        blouse_name: "Ivory Sequin Zari Blouse",
        blouse_price: 4400,
        choker_name: "Freshwater Pearl Choker",
        choker_price: 8900,
        jhumka_name: "Pearl Cascade Jhumkas",
        jhumka_price: 4600,
        bangles_name: "Ivory & Antique Gold Stack",
        bangles_price: 3300,
        belt_name: "Pearl Temple Ottiyanam",
        belt_price: 9400,
        look_anchors_json: JSON.stringify({
          order: 7,
          sareeFilter: "saturate(0.35) brightness(1.22)",
          blouseFilter: "saturate(0.28) brightness(1.22)",
          chokerFilter: "saturate(0.75) brightness(1.06)",
          earringsFilter: "saturate(0.8) brightness(1.05)",
          banglesFilter: "saturate(0.3) brightness(1.18)",
          beltFilter: "saturate(0.8) brightness(1.05)",
          anchors: {
            saree: { x: 0.5, y: 0.62, zoom: 1.9 },
            blouse: { x: 0.47, y: 0.34, zoom: 2.35 },
            choker: { x: 0.48, y: 0.27, zoom: 2.95 },
            earrings: { x: 0.44, y: 0.21, zoom: 3.15 },
            bangles: { x: 0.58, y: 0.47, zoom: 2.65 },
            belt: { x: 0.48, y: 0.48, zoom: 2.75 },
          },
        }),
      },
      customFieldFiles: {
        silk_texture_image: "assets/silks/silk-ivory.webp",
        soft_model_image: "assets/models/soft-ivory.webp",
        blouse_image: "assets/pieces/piece-blouse.webp",
        choker_image: "assets/pieces/piece-choker.webp",
        jhumka_image: "assets/pieces/piece-earrings.webp",
        bangles_image: "assets/pieces/piece-bangles.webp",
        belt_image: "assets/pieces/piece-belt.webp",
      },
    },
    {
      name: "Neelambari Zari",
      slug: "sapphire-zari",
      price: 31200,
      shortDescription: "Midnight indigo with silver-core gold",
      featured: true,
      categorySlugs: ["hero-silks", "kanjivaram", "zari-brocade"],
      imagePath: "assets/models/model-indigo.webp",
      customFields: {
        is_hero_silk: "true",
        hero_subtitle: "Midnight indigo with silver-core gold",
        silk_type: "Kanjivaram",
        colour_group: "Blue & Teal",
        warp_color: "#16329e",
        weft_color: "#071242",
        border_color: "#0a1652",
        zari_color: "#ecc15e",
        motif: "temple",
        swatch_bg: "repeating-linear-gradient(90deg, rgba(238,196,98,0.45) 0 1.2px, transparent 1.2px 6px), linear-gradient(135deg, #1d3fc0 0%, #071242 100%)",
        look_name: "Neelambari Dusk",
        blouse_name: "Midnight Indigo Zari Blouse",
        blouse_price: 4300,
        choker_name: "Antique Gold Temple Choker",
        choker_price: 9900,
        jhumka_name: "Kemp Dome Jhumkas",
        jhumka_price: 5000,
        bangles_name: "Sapphire & Gold Bangles",
        bangles_price: 3700,
        belt_name: "Kanchipuram Gold Ottiyanam",
        belt_price: 11000,
        look_anchors_json: JSON.stringify({
          order: 8,
          sareeFilter: "hue-rotate(48deg) brightness(0.82) saturate(1.2)",
          blouseFilter: "hue-rotate(225deg) brightness(0.68) saturate(1.2)",
          chokerFilter: "saturate(1.05)",
          banglesFilter: "brightness(0.92)",
          anchors: {
            saree: { x: 0.5, y: 0.62, zoom: 1.9 },
            blouse: { x: 0.47, y: 0.34, zoom: 2.35 },
            choker: { x: 0.48, y: 0.27, zoom: 2.95 },
            earrings: { x: 0.44, y: 0.21, zoom: 3.1 },
            bangles: { x: 0.58, y: 0.46, zoom: 2.65 },
            belt: { x: 0.48, y: 0.48, zoom: 2.75 },
          },
        }),
      },
      customFieldFiles: {
        silk_texture_image: "assets/silks/silk-indigo.webp",
        soft_model_image: "assets/models/soft-indigo.webp",
        blouse_image: "assets/pieces/piece-blouse.webp",
        choker_image: "assets/pieces/piece-choker.webp",
        jhumka_image: "assets/pieces/piece-earrings.webp",
        bangles_image: "assets/pieces/piece-bangles.webp",
        belt_image: "assets/pieces/piece-belt.webp",
      },
    },
  ];

  // Forever Sarees 42-piece catalog
  const baseForever = [
    ["Sandhanam Organza", "Georgette", "Gold & Ivory", 15900, "linear-gradient(155deg,#8d69c9 0%,#4e237c 100%)", "#3f1557", "assets/models/model-ivory.webp", "none"],
    ["Maalai Marigold Linen", "Cotton", "Orange & Yellow", 8900, "linear-gradient(155deg,#2bb2a6 0%,#0b6d6c 100%)", "#681140", "assets/models/model-marigold.webp", "none"],
    ["Arakku Temple Silk", "Kanjivaram", "Red & Maroon", 28400, "linear-gradient(155deg,#f6c844 0%,#d18815 100%)", "#7a0f25", "assets/models/model-crimson.webp", "none"],
    ["Kaavi Temple Kanjivaram", "Bridal", "Red & Maroon", 44200, "linear-gradient(155deg,#3ea3ea 0%,#1555a8 100%)", "#0f286e", "assets/models/model-crimson.webp", "hue-rotate(8deg) saturate(1.1)"],
    ["Magenta Shot Silk", "Kanjivaram", "Magenta & Plum", 29800, "linear-gradient(155deg,#6f2dc2 0%,#33126b 100%)", "#4d0b39", "assets/models/model-magenta.webp", "none"],
    ["Turquoise Fish Pallu", "Kanjivaram", "Blue & Teal", 24600, "linear-gradient(155deg,#f07a5f 0%,#b83333 100%)", "#07434d", "assets/models/model-turquoise.webp", "none"],
    ["Varanasi Amethyst", "Banarasi & Paithani", "Magenta & Plum", 32400, "linear-gradient(155deg,#e4b45c 0%,#a87119 100%)", "#410e58", "assets/models/model-violet.webp", "none"],
    ["Maragatham Temple Pattu", "Kanjivaram", "Green", 28500, "linear-gradient(155deg,#d85a77 0%,#831d37 100%)", "#09452a", "assets/models/model-emerald.webp", "none"],
    ["Neelambari Zari Stripe", "Kanjivaram", "Blue & Teal", 31200, "linear-gradient(155deg,#f2c14e 0%,#c77d12 100%)", "#0b1854", "assets/models/model-indigo.webp", "none"],
    ["Ponni Tissue Kanjivaram", "Bridal", "Gold & Ivory", 39600, "linear-gradient(155deg,#b43448 0%,#631120 100%)", "#583f1a", "assets/models/model-ivory.webp", "saturate(1.15) sepia(0.18)"],
    ["Koorai Rani Checks", "Soft Silk", "Magenta & Plum", 18400, "linear-gradient(155deg,#35a79c 0%,#0f6262 100%)", "#681136", "assets/models/model-magenta.webp", "hue-rotate(-14deg) saturate(1.1)"],
    ["Galli Sindoor Drape", "Georgette", "Red & Maroon", 19200, "linear-gradient(155deg,#ead18b 0%,#b88b2e 100%)", "#7a0e1d", "assets/models/model-crimson.webp", "brightness(1.06) saturate(1.15)"],
    ["Kanchipuram Lotus Bloom", "Kanjivaram", "Orange & Yellow", 27400, "linear-gradient(155deg,#4f53b8 0%,#23256e 100%)", "#7c2b0a", "assets/models/model-marigold.webp", "saturate(1.08)"],
    ["Pachai Muhurtham Silk", "Bridal", "Green", 37800, "linear-gradient(155deg,#e59c41 0%,#a8560d 100%)", "#0a4a2d", "assets/models/model-emerald.webp", "brightness(1.04)"],
  ] as const;

  const kinds = ["Kanjivaram", "Banarasi & Paithani", "Bridal", "Soft Silk", "Georgette", "Cotton"];
  const prefixes = ["", "Heirloom ", "Sanctum ", "Royal "];
  const foreverProducts: ProductSeedInput[] = [];
  for (let i = 0; i < 42; i++) {
    const b = baseForever[i % baseForever.length];
    const cycle = Math.floor(i / baseForever.length);
    const name = cycle > 0 && i >= 14 ? prefixes[cycle] + b[0] : b[0];
    const price = Math.max(7900, b[3] + (cycle === 0 ? 0 : cycle === 1 ? 2600 : -1400));
    const kind = cycle === 2 && i % 3 === 0 ? kinds[(i + 2) % kinds.length] : b[1];
    foreverProducts.push({
      name,
      slug: `forever-${i + 1}-${toSlug(name)}`,
      price,
      shortDescription: `${kind} · ${b[2]}`,
      categorySlugs: ["forever-sarees", toSlug(kind)],
      imagePath: b[6],
      customFields: {
        is_forever_saree: "true",
        silk_type: kind,
        colour_group: b[2],
        card_bg: b[4],
        card_bottom: b[5],
        image_filter: b[7],
      },
    });
  }

  // 25 Rack Pieces (Silk Sarees, Half Sarees, Full/Half Blouses)
  const rackRaw: Array<[string, string, string[], number, string, string[], string, string]> = [
    ["Koorai Rani Checks", "Silk saree", ["silk-sarees", "checked-sarees"], 18900, "assets/rack/rack-checks-rani.webp", ["Free Drape", "34", "36", "38", "40"], "#c91b5e", "#e4a72d"],
    ["Neelambari Royal Stripes", "Silk saree", ["silk-sarees", "zari-brocade"], 24400, "assets/rack/rack-indigo.webp", ["Free Drape", "34", "36", "38", "40"], "#1130a8", "#0a1954"],
    ["Sandhanam Temple Butti", "Silk saree", ["silk-sarees", "zari-brocade"], 21500, "assets/rack/rack-ivory.webp", ["Free Drape", "34", "36", "38"], "#eae0cd", "#bfa67c"],
    ["Koorai Madras Checks", "Silk saree", ["silk-sarees", "checked-sarees"], 16900, "assets/rack/rack-checks.webp", ["34", "36", "38", "40", "42"], "#c45b2d", "#2d6870"],
    ["Magenta Shot Border", "Silk saree", ["silk-sarees"], 29800, "assets/rack/rack-magenta.webp", ["Free Drape", "36", "38", "40"], "#cc1668", "#521599"],
    ["Temple Gold Brocade", "Silk saree", ["silk-sarees", "zari-brocade"], 32000, "assets/rack/rack-gold.webp", ["Free Drape", "34", "36", "38"], "#c99b2a", "#785610"],
    ["Mayil Kattam Checks", "Silk saree", ["silk-sarees", "checked-sarees"], 17800, "assets/rack/rack-checks-emerald.webp", ["34", "36", "38", "40", "42"], "#b99c2d", "#2a634b"],
    ["Maragatham Madras Checks", "Silk saree", ["silk-sarees", "checked-sarees"], 19400, "assets/rack/rack-checks-emerald.webp", ["34", "36", "38", "40"], "#196f49", "#a34a2c"],
    ["Kumkum Rose Checks", "Silk saree", ["silk-sarees", "checked-sarees"], 18200, "assets/rack/rack-checks-rani.webp", ["34", "36", "38", "40", "42"], "#b81a4b", "#f0cad4"],
    ["Kaveri Half-Saree Set", "Half saree", ["half-sarees"], 22400, "assets/rack/rack-crimson.webp", ["34", "36", "38", "40"], "#cf2d55", "#df9a30"],
    ["Turquoise Pavadai Set", "Half saree", ["half-sarees"], 21200, "assets/rack/rack-turquoise.webp", ["34", "36", "38", "40"], "#0d8d8f", "#d6a442"],
    ["Vasantham Marigold Langa", "Half saree", ["half-sarees"], 20800, "assets/rack/rack-marigold.webp", ["34", "36", "38"], "#de7814", "#8f2c0b"],
    ["Pachai Temple Half-Saree", "Half saree", ["half-sarees"], 23100, "assets/rack/rack-emerald.webp", ["34", "36", "38", "40"], "#107a45", "#9c2333"],
    ["Arakku Full-Sleeve Blouse", "Full-sleeve blouse", ["full-blouses", "zari-brocade"], 5800, "assets/rack/rack-blouse-crimson.webp", ["32", "34", "36", "38", "40", "42"], "#98152b", "#e4b756"],
    ["Neelam Velvet Zari Blouse", "Full-sleeve blouse", ["full-blouses"], 6100, "assets/rack/rack-blouse-indigo.webp", ["32", "34", "36", "38", "40"], "#142d8a", "#e2b555"],
    ["Emerald Brocade Full-Sleeve", "Full-sleeve blouse", ["full-blouses"], 5900, "assets/rack/rack-blouse-emerald.webp", ["34", "36", "38", "40", "42"], "#0f7343", "#e5b858"],
    ["Ivory Banarasi Full-Sleeve", "Full-sleeve blouse", ["full-blouses"], 6400, "assets/rack/rack-blouse-ivory.webp", ["34", "36", "38", "40"], "#ebe0cc", "#cba65d"],
    ["Coral Rose Maggam Blouse", "Half-sleeve blouse", ["half-blouses"], 3900, "assets/rack/rack-blouse.webp", ["32", "34", "36", "38", "40", "42"], "#d85560", "#e8c16d"],
    ["Kumkum Classic Kanchipuram", "Half-sleeve blouse", ["half-blouses"], 4200, "assets/rack/rack-blouse-crimson.webp", ["34", "36", "38", "40", "42"], "#98152b", "#e2b555"],
    ["Rani Pink Temple Sleeve", "Half-sleeve blouse", ["half-blouses"], 4400, "assets/rack/rack-blouse-amethyst.webp", ["34", "36", "38", "40"], "#ca1d68", "#ecc364"],
    ["Turquoise Korvai Blouse", "Half-sleeve blouse", ["half-blouses"], 4100, "assets/rack/rack-blouse-turquoise.webp", ["32", "34", "36", "38", "40"], "#0d888b", "#e3b859"],
    ["Amethyst Zari Elbow Blouse", "Half-sleeve blouse", ["half-blouses"], 4600, "assets/rack/rack-blouse-amethyst.webp", ["34", "36", "38", "40", "42"], "#6e1d8c", "#e2b555"],
    ["Marigold Tissue Blouse", "Half-sleeve blouse", ["half-blouses"], 4300, "assets/rack/rack-blouse-gold.webp", ["34", "36", "38", "40"], "#e08319", "#f2d06e"],
    ["Pachai Gold Border Blouse", "Half-sleeve blouse", ["half-blouses"], 4500, "assets/rack/rack-blouse-emerald.webp", ["34", "36", "38", "40", "42"], "#0d7644", "#e3b656"],
    ["Gold Tissue Brocade Blouse", "Half-sleeve blouse", ["half-blouses"], 4900, "assets/rack/rack-blouse-gold.webp", ["34", "36", "38", "40"], "#cfa13b", "#8f691b"],
  ];

  const rackProducts: ProductSeedInput[] = rackRaw.map(([name, typeLabel, cats, price, assetPath, sizes, warp, weft], idx) => ({
    name,
    slug: `rack-${idx + 1}-${toSlug(name)}`,
    price,
    shortDescription: typeLabel,
    categorySlugs: cats,
    imagePath: assetPath,
    customFields: {
      is_rack_piece: "true",
      silk_type: typeLabel,
      sizes: sizes.join(", "),
      warp_color: warp,
      weft_color: weft,
    },
    customFieldFiles: { rack_image: assetPath },
  }));

  await ensureProducts([...heroSilksAndLooks, ...foreverProducts, ...rackProducts], bySlug, resolveAsset);

  // 6 Aruvi Module Builder Modules (Moods, Muse, Reels, Bridal, Loom, Ticker)
  const aruviModules: ModuleSeedSpec[] = [
    {
      name: "Aruvi Moods",
      slug: "aruvi-moods",
      icon: "palette2",
      slugKey: "title",
      layout: [
        col("am_m", 8, [{
          id: "am_s1",
          title: "Mood Card",
          rows: [
            [[6, txt("am_t", "Title", "title", { required: true, show_column: true })], [6, txt("am_c", "Caption", "caption", { show_column: true })]],
            [[4, txt("am_w", "Warp Color", "warp")], [4, txt("am_wf", "Weft Color", "weft")], [4, txt("am_z", "Zari Color", "zari")]],
            [[8, txt("am_bg", "Backdrop Gradient", "backdrop")], [4, txt("am_tgt", "Target Anchor", "target")]],
            [[12, num("am_ord", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        }]),
        col("am_imgc", 4, [{
          id: "am_s2",
          title: "Images",
          rows: [
            [[12, img("am_img", "Model Image", "image", { show_column: true })]],
            [[12, img("am_simg", "Silk Swatch Image", "silk_image")]],
          ],
        }]),
      ],
      records: [
        { values: { title: "Wedding Edit", caption: "Kumkum reds for the seven steps", warp: "#b01428", weft: "#530711", zari: "#e7bc5b", backdrop: "linear-gradient(180deg, #ead8c3 0%, #cfb290 55%, #8a6445 100%)", target: "#bridal", image: "assets/models/model-crimson.webp", silk_image: "assets/silks/silk-crimson.webp", sort_order: 1 } },
        { values: { title: "Kanchipuram Icons", caption: "Temple korvai borders in river light", warp: "#0a8989", weft: "#05444d", zari: "#e6bb5c", backdrop: "linear-gradient(180deg, #dce9e8 0%, #99bdbb 55%, #4d7070 100%)", target: "#try-the-look", image: "assets/models/model-turquoise.webp", silk_image: "assets/silks/silk-teal.webp", sort_order: 2 } },
        { values: { title: "Banarasi Heirlooms", caption: "Twilight brocades woven on the ghat", warp: "#7d1da0", weft: "#360952", zari: "#e5b95b", backdrop: "linear-gradient(180deg, #e5d8eb 0%, #ab8ec0 55%, #5c3f73 100%)", target: "#the-muse", image: "assets/models/model-violet.webp", silk_image: "assets/silks/silk-violet.webp", sort_order: 3 } },
        { values: { title: "Festive Radiance", caption: "Marigold, lamplight, laughter", warp: "#e77a14", weft: "#8f3107", zari: "#f5d272", backdrop: "radial-gradient(circle at 50% 25%, #f5ebd4 0%, #c8a26d 45%, #56452e 100%)", target: "#all-sarees", image: "assets/models/model-marigold.webp", silk_image: "assets/silks/silk-marigold.webp", sort_order: 4 } },
        { values: { title: "Zari Signatures", caption: "Pure gold threads in leaf and flame", warp: "#0e8138", weft: "#063d1b", zari: "#e8bf5e", backdrop: "linear-gradient(180deg, #dfeae0 0%, #94b898 55%, #426146 100%)", target: "#the-rack", image: "assets/models/model-emerald.webp", silk_image: "assets/silks/silk-emerald.webp", sort_order: 5 } },
        { values: { title: "Bridal Élan", caption: "Heirloom shot silks for every vow", warp: "#d1175c", weft: "#5d092b", zari: "#ecc364", backdrop: "linear-gradient(180deg, #f1dce2 0%, #cb95a6 55%, #6d3a4b 100%)", target: "#the-loom", image: "assets/models/model-magenta.webp", silk_image: "assets/silks/silk-magenta.webp", sort_order: 6 } },
      ],
    },
    {
      name: "Aruvi Muse",
      slug: "aruvi-muse",
      icon: "sparkles",
      slugKey: "title",
      layout: [
        col("ams_m", 8, [{
          id: "ams_s1",
          title: "Muse Panel",
          rows: [
            [[6, txt("ams_t", "Title", "title", { required: true, show_column: true })], [6, txt("ams_k", "Weave Kind", "kind", { show_column: true })]],
            [[12, area("ams_d", "Description", "description")]],
            [[4, num("ams_p", "Price", "price", { show_column: true })], [4, txt("ams_bg", "Background Color", "bg")], [4, txt("ams_ac", "Accent Color", "accent")]],
            [[12, num("ams_ord", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        }]),
        col("ams_imgc", 4, [{ id: "ams_s2", title: "Portrait", rows: [[[12, img("ams_i", "Model Photo", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Wine Georgette Flight", kind: "Georgette silk", description: "Plain wine drape, pallu caught mid-swirl.", price: 34800, bg: "#212c30", accent: "#c92a3e", image: "assets/models/model-crimson.webp", sort_order: 1 } },
        { values: { title: "Saffron Muhurtham Gold", kind: "Kanjivaram silk", description: "Woven marigold silk with temple border.", price: 36200, bg: "#1e1612", accent: "#e39026", image: "assets/models/model-marigold.webp", sort_order: 2 } },
        { values: { title: "Magenta Twilight Weave", kind: "Shot Kanjivaram", description: "Magenta warp on violet weft, pure silver zari.", price: 29800, bg: "#251735", accent: "#cf2473", image: "assets/models/model-magenta.webp", sort_order: 3 } },
        { values: { title: "Turquoise River Drape", kind: "Kanchipuram Korvai", description: "Fish-motif pallu framed in antique temple gold.", price: 24600, bg: "#122628", accent: "#12989a", image: "assets/models/model-turquoise.webp", sort_order: 4 } },
        { values: { title: "Amethyst Court Brocade", kind: "Banarasi Katan", description: "Hand-loomed kadhua florals on deep plum silk.", price: 32400, bg: "#24142b", accent: "#8e32a8", image: "assets/models/model-violet.webp", sort_order: 5 } },
        { values: { title: "Maragatham Sanctum", kind: "Temple Pattu", description: "Forest green silk with rudraksha zari weave.", price: 28500, bg: "#132419", accent: "#18854e", image: "assets/models/model-emerald.webp", sort_order: 6 } },
        { values: { title: "Sandhanam Whisper", kind: "Tissue Organza", description: "Gossamer ivory gold organza for evening light.", price: 22900, bg: "#27221b", accent: "#d6ba84", image: "assets/models/model-ivory.webp", sort_order: 7 } },
        { values: { title: "Neelambari Starlight", kind: "Pure Zari Stripe", description: "Sapphire indigo laced with pure zari weft.", price: 31200, bg: "#111936", accent: "#3358d4", image: "assets/models/model-indigo.webp", sort_order: 8 } },
        { values: { title: "Arakku Temple Flame", kind: "Bridal Kanjivaram", description: "Heirloom wedding crimson woven for six yards.", price: 38700, bg: "#2b1014", accent: "#b81a30", image: "assets/models/model-crimson.webp", sort_order: 9 } },
        { values: { title: "Deepavali Gold Drape", kind: "Festive Tissue", description: "Amber silk catching every lamp in the room.", price: 27400, bg: "#261a0e", accent: "#e09524", image: "assets/models/model-marigold.webp", sort_order: 10 } },
      ],
    },
    {
      name: "Aruvi Reels",
      slug: "aruvi-reels",
      icon: "film",
      slugKey: "title",
      layout: [
        col("ar_m", 8, [{
          id: "ar_s1",
          title: "Reel Story",
          rows: [
            [[6, txt("ar_t", "Title", "title", { required: true, show_column: true })], [3, txt("ar_c", "Code", "code", { show_column: true })], [3, txt("ar_d", "Duration", "duration")]],
            [[4, txt("ar_k", "Silk Kind", "kind")], [4, txt("ar_p", "Location / Mood", "place")], [4, num("ar_pr", "Price", "price", { show_column: true })]],
            [[8, txt("ar_bg", "Gradient CSS", "bg")], [4, num("ar_ord", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        }]),
        col("ar_imgc", 4, [{ id: "ar_s2", title: "Poster Image", rows: [[[12, img("ar_i", "Model Photo", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Ponni Kanjivaram", code: "REEL 01", duration: "0:16", kind: "TISSUE KANJIVARAM", place: "Lamp room, Kanchipuram", price: 34200, bg: "linear-gradient(180deg, #985513 0%, #3d1d06 100%)", image: "assets/models/model-marigold.webp", sort_order: 1 } },
        { values: { title: "Marina Morning", code: "REEL 02", duration: "0:31", kind: "HAND-BLOCK COTTON", place: "Mylapore to the sea", price: 14800, bg: "linear-gradient(180deg, #876c55 0%, #2a2018 100%)", image: "assets/models/model-ivory.webp", sort_order: 2 } },
        { values: { title: "Kaali Banarasi", code: "REEL 03", duration: "0:17", kind: "BANARASI KATAN", place: "Studio, Varanasi red", price: 36500, bg: "linear-gradient(180deg, #741612 0%, #210706 100%)", image: "assets/models/model-crimson.webp", sort_order: 3 } },
        { values: { title: "Pachai Pattu", code: "REEL 04", duration: "0:15", kind: "KANJIVARAM SILK", place: "The bride's chamber", price: 28500, bg: "linear-gradient(180deg, #4b6137 0%, #1c2414 100%)", image: "assets/models/model-emerald.webp", sort_order: 4 } },
        { values: { title: "Galli Sindoor", code: "REEL 05", duration: "0:38", kind: "GEORGETTE SILK", place: "Old-city lanes", price: 26400, bg: "linear-gradient(180deg, #8f223d 0%, #2e0d15 100%)", image: "assets/models/model-magenta.webp", sort_order: 5 } },
      ],
    },
    {
      name: "Aruvi Bridal",
      slug: "aruvi-bridal",
      icon: "gem",
      slugKey: "title",
      layout: [
        col("ab_m", 8, [{
          id: "ab_s1",
          title: "Bridal Brass Lamp Look",
          rows: [
            [[6, txt("ab_t", "Title", "title", { required: true, show_column: true })], [6, txt("ab_sub", "Subtitle", "subtitle", { show_column: true })]],
            [[4, num("ab_pr", "Price", "price", { show_column: true })], [4, num("ab_x", "Lamp X %", "x_pct", { default_value: "50" })], [4, num("ab_ord", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        }]),
        col("ab_imgc", 4, [{ id: "ab_s2", title: "Portrait", rows: [[[12, img("ab_i", "Model Photo", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Vellai Pearl Mandapam", subtitle: "Ivory tissue · Pure silver zari", price: 41200, x_pct: 10, image: "assets/models/model-ivory.webp", sort_order: 1 } },
        { values: { title: "Surya Marigold Drape", subtitle: "Saffron Kanjivaram · Temple border", price: 34900, x_pct: 23, image: "assets/models/model-marigold.webp", sort_order: 2 } },
        { values: { title: "Thulasi Emerald Bridal", subtitle: "Forest pattu · Rudraksha border", price: 36400, x_pct: 35.5, image: "assets/models/model-emerald.webp", sort_order: 3 } },
        { values: { title: "Arakku Nischayam Silk", subtitle: "Kanjivaram · Temple border", price: 38700, x_pct: 50, image: "assets/models/model-crimson.webp", sort_order: 4 } },
        { values: { title: "Koorai Muhurtham", subtitle: "Magenta shot silk · Nine-yard border", price: 42500, x_pct: 64.5, image: "assets/models/model-magenta.webp", sort_order: 5 } },
        { values: { title: "Karpagam Amethyst Zari", subtitle: "Banarasi katan · Antique kadhua", price: 39800, x_pct: 77, image: "assets/models/model-violet.webp", sort_order: 6 } },
        { values: { title: "Neelam Twilight Bridal", subtitle: "Sapphire silk · Korvai temple border", price: 37600, x_pct: 90, image: "assets/models/model-indigo.webp", sort_order: 7 } },
      ],
    },
    {
      name: "Aruvi Loom",
      slug: "aruvi-loom",
      icon: "grid-3x3",
      slugKey: "title",
      layout: [
        col("al_m", 12, [{
          id: "al_s1",
          title: "Handloom Swatch",
          rows: [
            [[5, txt("al_t", "Title", "title", { required: true, show_column: true })], [3, txt("al_pat", "Pattern", "pattern", { show_column: true })], [2, num("al_pr", "Price", "price", { show_column: true })], [2, num("al_ord", "Order", "sort_order", { default_value: "1" })]],
            [[4, txt("al_c1", "Thread Color 1", "c1")], [4, txt("al_c2", "Thread Color 2", "c2")], [4, txt("al_c3", "Thread Color 3", "c3")]],
            [[12, txt("al_sw", "Swatch Background CSS", "swatch")]],
          ],
        }]),
      ],
      records: [
        { values: { title: "Koorai Rani Checks", price: 18400, pattern: "checks", c1: "#8b1644", c2: "#e2b54f", c3: "#c9235c", swatch: "repeating-conic-gradient(#8b1644 0% 25%, #e2b54f 0% 50%) 0 0 / 12px 12px", sort_order: 1 } },
        { values: { title: "Neelambari Royal", price: 21800, pattern: "stripes", c1: "#12298a", c2: "#081245", c3: "#e7bc5a", swatch: "linear-gradient(135deg, #1b3cc0 0%, #071140 100%)", sort_order: 2 } },
        { values: { title: "Sandhanam Brocade", price: 19600, pattern: "butti", c1: "#ebe1cf", c2: "#cfb991", c3: "#b98c35", swatch: "radial-gradient(circle at 40% 40%, #f5efe3 0%, #cbb78e 100%)", sort_order: 3 } },
        { values: { title: "Koorai Madras Checks", price: 16900, pattern: "madras", c1: "#b84c27", c2: "#2d6870", c3: "#e3b859", swatch: "repeating-linear-gradient(0deg, #b84c27 0 6px, #2d6870 6px 12px, #e3b859 12px 15px)", sort_order: 4 } },
        { values: { title: "Magenta Shot Silk", price: 23400, pattern: "shot", c1: "#d9196f", c2: "#4e128a", c3: "#ecc262", swatch: "linear-gradient(135deg, #e01a74 0%, #4e128a 100%)", sort_order: 5 } },
        { values: { title: "Temple Gold Brocade", price: 32000, pattern: "peacock", c1: "#7e6022", c2: "#574011", c3: "#f2d074", swatch: "radial-gradient(circle at 40% 35%, #f2d074 0%, #7d5c18 100%)", sort_order: 6 } },
        { values: { title: "Marigold Stripes", price: 17500, pattern: "checks", c1: "#d87a14", c2: "#2b5e4c", c3: "#f0cc6c", swatch: "linear-gradient(135deg, #e3861a 0%, #8f3909 100%)", sort_order: 7 } },
        { values: { title: "Maragatham Checks", price: 20400, pattern: "madras", c1: "#0f6a40", c2: "#133a6b", c3: "#e2b859", swatch: "linear-gradient(135deg, #107847 0%, #0d325e 100%)", sort_order: 8 } },
        { values: { title: "Rani Tartan Zari", price: 19200, pattern: "checks", c1: "#b81a52", c2: "#520b28", c3: "#f4c76a", swatch: "repeating-linear-gradient(90deg, #b81a52 0 7px, #520b28 7px 14px)", sort_order: 9 } },
        { values: { title: "Arakku Temple Red", price: 24800, pattern: "butti", c1: "#8e1326", c2: "#570713", c3: "#ecc05c", swatch: "linear-gradient(135deg, #a6162c 0%, #4d0611 100%)", sort_order: 10 } },
      ],
    },
    {
      name: "Aruvi Ticker",
      slug: "aruvi-ticker",
      icon: "megaphone",
      slugKey: "title",
      layout: [
        col("atk_m", 12, [{
          id: "atk_s1",
          title: "Ticker Highlight",
          rows: [[[4, txt("atk_t", "Badge Title", "title", { required: true, show_column: true })], [6, txt("atk_d", "Description", "description", { show_column: true })], [2, num("atk_o", "Order", "sort_order", { default_value: "1" })]]],
        }]),
      ],
      records: [
        { values: { title: "TRY THE LOOK", description: "Eight Kanjivaram looks, styled head to toe", sort_order: 1 } },
        { values: { title: "ALL SAREES", description: "Every drape in one endless row", sort_order: 2 } },
        { values: { title: "PURE ZARI", description: "Silver-core zari woven into every temple border", sort_order: 3 } },
        { values: { title: "THE RACK", description: "Browse the full rail of silks", sort_order: 4 } },
        { values: { title: "THE MUSE REELS", description: "Five drapes, filmed the way they are lived in", sort_order: 5 } },
        { values: { title: "BRIDAL", description: "Heirloom bridal silks for the day that matters", sort_order: 6 } },
        { values: { title: "THE LOOMS", description: "Handwoven in Kanchipuram, one saree at a time", sort_order: 7 } },
      ],
    },
  ];

  await seedModulesFromSpecs(aruviModules, resolveAsset);
}

/* ============================================================================
 * 2. LAY'S CRUNCH EXPERIENCE SEEDS (Products + Custom Fields + FAQ + Chapters)
 * ========================================================================== */

async function seedLaysCrunch(): Promise<void> {
  const resolveAsset = createThemeAssetResolver("lays-crunch-experience");

  await ensureCustomFieldGroup({
    name: "Flavor & Pack Attributes",
    slug: "flavor-pack-attributes",
    module: "products",
    fields: [
      { label: "Flavor Index (01..09)", name: "flavor_index", type: "text" },
      { label: "Display Lines (pipe | separated)", name: "hero_lines", type: "text" },
      { label: "Top Eyebrow Note", name: "note", type: "text" },
      { label: "Primary Color (Hex)", name: "color", type: "text" },
      { label: "Deep Shadow Color (Hex)", name: "deep", type: "text" },
      { label: "Glow Color (Hex)", name: "glow", type: "text" },
      { label: "Ink Color", name: "ink", type: "text" },
      { label: "Card Ink Color", name: "card_ink", type: "text" },
      { label: "Stitch Color", name: "stitch", type: "text" },
      { label: "Chip Tint Color", name: "chip_tint", type: "text" },
      { label: "Ingredient Motif", name: "ingredient_type", type: "text" },
      { label: "Crunch Meter (0-100)", name: "crunch_score", type: "number" },
      { label: "Heat Meter (0-100)", name: "heat_score", type: "number" },
      { label: "Tang Meter (0-100)", name: "tang_score", type: "number" },
      { label: "Richness Meter (0-100)", name: "richness_score", type: "number" },
      { label: "Is Hero Default (true/false)", name: "is_hero_default", type: "text" },
      { label: "Is Story Specimen (true/false)", name: "is_story_specimen", type: "text" },
      { label: "3D Front Wrap Texture Image", name: "pack_image", type: "file", fileReturnType: "url" },
    ],
  });

  const { bySlug } = await ensureCategories("product", [
    { name: "Chips & Crisps", slug: "chips-crisps", isFeatured: true, imagePath: "assets/packs/classic-cutout.webp" },
    { name: "Spicy & Chili", slug: "spicy-chili", imagePath: "assets/packs/flamin-hot-cutout.webp" },
    { name: "Classic & Savory", slug: "classic-savory", imagePath: "assets/packs/cheddar-sour-cream-cutout.webp" },
    { name: "Tangy & Zesty", slug: "tangy-zesty", imagePath: "assets/packs/salt-vinegar-cutout.webp" },
  ], resolveAsset);

  const flavors: Array<{
    slug: string;
    index: string;
    name: string;
    lines: string[];
    note: string;
    color: string;
    deep: string;
    glow: string;
    ink: string;
    cardInk: string;
    stitch: string;
    chipTint: string;
    ingredientType: string;
    description: string;
    meters: [number, number, number, number];
    cats: string[];
    heroDefault?: boolean;
    storySpecimen?: boolean;
  }> = [
    { slug: "classic", index: "01", name: "Classic", lines: ["CLASSIC"], note: "SEA SALT & GOLDEN POTATO • CRUNCH LEVEL 08/10", color: "#EBB305", deep: "#9A6B00", glow: "#FFDA47", ink: "#141311", cardInk: "#141311", stitch: "rgba(20, 19, 17, 0.28)", chipTint: "#F5C443", ingredientType: "potato", description: "Three ingredients, zero shortcuts: farm-grown potatoes sliced thin, golden-cooked, and finished with crisp sea salt.", meters: [82, 5, 18, 65], cats: ["chips-crisps", "classic-savory"] },
    { slug: "sour-cream-onion", index: "02", name: "Sour Cream & Onion", lines: ["SOUR CREAM", "& ONION"], note: "GARDEN CHIVES & TANGY CREAM • CRUNCH LEVEL 08/10", color: "#199A41", deep: "#0B5322", glow: "#3FD96F", ink: "#FFFFFF", cardInk: "#FFFFFF", stitch: "rgba(255, 255, 255, 0.32)", chipTint: "#E9C567", ingredientType: "onion", description: "Velvety cultured sour cream meets crisp green onion and sweet garden chives over wafer-light golden chips.", meters: [80, 12, 68, 88], cats: ["chips-crisps", "classic-savory"] },
    { slug: "barbecue", index: "03", name: "Barbecue", lines: ["BARBECUE"], note: "SMOKY BROWN SUGAR & WOODFIRE • CRUNCH LEVEL 09/10", color: "#C84B19", deep: "#5E1E07", glow: "#F26C35", ink: "#FFFFFF", cardInk: "#FFFFFF", stitch: "rgba(255, 255, 255, 0.32)", chipTint: "#DC6B27", ingredientType: "skewer", description: "Hickory-smoked paprika, caramelized molasses, and toasted garlic layered for a backyard grill finish.", meters: [86, 42, 58, 82], cats: ["chips-crisps", "spicy-chili"] },
    { slug: "salt-vinegar", index: "04", name: "Salt & Vinegar", lines: ["SALT &", "VINEGAR"], note: "SHARP MALT ZING & SEA SALT • CRUNCH LEVEL 09/10", color: "#1C8AE2", deep: "#0B4B85", glow: "#4BB4FF", ink: "#FFFFFF", cardInk: "#FFFFFF", stitch: "rgba(255, 255, 255, 0.34)", chipTint: "#F2C955", ingredientType: "vinegar", description: "Bright, mouth-watering vinegar tang balanced against coarse flake salt for an electric palate snap.", meters: [92, 8, 98, 40], cats: ["chips-crisps", "tangy-zesty"] },
    { slug: "flamin-hot", index: "05", name: "Flamin' Hot", lines: ["FLAMIN'", "HOT"], note: "FIERY CHILI DUST • CRUNCH LEVEL 09/10", color: "#CF102D", deep: "#690615", glow: "#FF3654", ink: "#FFFFFF", cardInk: "#FFFFFF", stitch: "rgba(255, 255, 255, 0.32)", chipTint: "#DF2935", ingredientType: "chili", description: "Bold red chili heat dusted generously across crisp potato ridges — builds fast and lingers with smoky lime.", meters: [90, 96, 54, 72], cats: ["chips-crisps", "spicy-chili"], heroDefault: true },
    { slug: "cheddar-sour-cream", index: "06", name: "Cheddar & Sour Cream", lines: ["CHEDDAR &", "SOUR CREAM"], note: "AGED CHEDDAR & COOL CREAM • CRUNCH LEVEL 09/10", color: "#EE6314", deep: "#8E3205", glow: "#FF8C42", ink: "#FFFFFF", cardInk: "#FFFFFF", stitch: "rgba(255, 255, 255, 0.32)", chipTint: "#EC8222", ingredientType: "cheddar", description: "Sharp aged cheddar richness mellowed by cool sour cream — bold cheesy dust in every fold.", meters: [88, 15, 46, 94], cats: ["chips-crisps", "classic-savory"] },
    { slug: "all-dressed", index: "07", name: "All Dressed", lines: ["ALL", "DRESSED"], note: "SWEET, TANGY, SMOKY & SAVORY • CRUNCH LEVEL 09/10", color: "#6E2282", deep: "#3B0E47", glow: "#AC4BC4", ink: "#FFFFFF", cardInk: "#FFFFFF", stitch: "rgba(255, 255, 255, 0.32)", chipTint: "#CE573A", ingredientType: "ketchup", description: "The cult-favorite mashup: ripe tomato ketchup, salt & vinegar tang, smoky barbecue, and sweet onion all at once.", meters: [89, 36, 84, 86], cats: ["chips-crisps", "tangy-zesty"] },
    { slug: "sweet-southern-heat", index: "08", name: "Sweet Southern Heat Barbecue", lines: ["SWEET SOUTHERN", "HEAT BARBECUE"], note: "HONEY MOLASSES & RED PEPPER • CRUNCH LEVEL 09/10", color: "#911B1B", deep: "#4A0909", glow: "#DA3B3B", ink: "#FFFFFF", cardInk: "#FFFFFF", stitch: "rgba(255, 255, 255, 0.32)", chipTint: "#D24B24", ingredientType: "chili", description: "Slow-simmered southern honey BBQ glaze kicked up with cracked cayenne pepper and smoky char.", meters: [88, 74, 62, 85], cats: ["chips-crisps", "spicy-chili"], storySpecimen: true },
    { slug: "bacon-grilled-cheese", index: "09", name: "Bacon Grilled Cheese", lines: ["BACON GRILLED", "CHEESE"], note: "SMOKED BACON & TOASTED MELT • CRUNCH LEVEL 08/10", color: "#DF9434", deep: "#7D4508", glow: "#FFBA54", ink: "#FFFFFF", cardInk: "#141311", stitch: "rgba(20, 19, 17, 0.25)", chipTint: "#DFAA54", ingredientType: "cheese-toast", description: "Buttery toasted sourdough, melted American cheddar, and crispy applewood-smoked bacon bits.", meters: [84, 18, 28, 96], cats: ["chips-crisps", "classic-savory"] },
  ];

  await ensureProducts(
    flavors.map((fl) => ({
      name: fl.name,
      slug: fl.slug,
      shortDescription: fl.note,
      description: fl.description,
      price: 2.49,
      categorySlugs: fl.cats,
      imagePath: `assets/packs/${fl.slug}-cutout.webp`,
      featured: true,
      hot: fl.meters[1] >= 70,
      trending: true,
      customFields: {
        flavor_index: fl.index,
        hero_lines: fl.lines.join("|"),
        note: fl.note,
        color: fl.color,
        deep: fl.deep,
        glow: fl.glow,
        ink: fl.ink,
        card_ink: fl.cardInk,
        stitch: fl.stitch,
        chip_tint: fl.chipTint,
        ingredient_type: fl.ingredientType,
        crunch_score: fl.meters[0],
        heat_score: fl.meters[1],
        tang_score: fl.meters[2],
        richness_score: fl.meters[3],
        is_hero_default: fl.heroDefault ? "true" : "false",
        is_story_specimen: fl.storySpecimen ? "true" : "false",
      },
      customFieldFiles: { pack_image: `assets/packs/${fl.slug}-front.webp` },
    })),
    bySlug,
    resolveAsset,
  );

  await ensureFaq({
    slug: "crunch-qa",
    title: "Crunch Lab Q&A",
    items: [
      { question: "How are the 3D Lay's bags constructed in the browser?", answer: "A single WebGL Three.js canvas stays fixed behind the page. Every bag uses a custom displaced pillow geometry with heat-crimped top and bottom seals, specular foil lighting, and official WebP pack photography." },
      { question: "Why does the Shop Wall match the Hero 3D bags?", answer: "Every flavor bag is stored in our Media catalog in WebP and renders consistently across the interactive 3D shelf, the Shop Wall, and the hanging Rack." },
      { question: "How does the 3-Pack Build-a-Box pricing work?", answer: "Single bags reflect your catalog unit pricing. Completing any 3-flavor mix unlocks the automatic bundle discount right inside the Build-a-Box tray." },
      { question: "Can flavor packs, colors, and Q&A be customized in Admin?", answer: "Yes! Every flavor name, description, price, color hex, crunch/heat meter score, and WebP bag art comes from Products & Custom Fields, and Q&As come directly from CMS → FAQ." },
    ],
  });

  await seedModulesFromSpecs([
    {
      name: "Crunch Story Chapters",
      slug: "crunch-chapters",
      icon: "layers",
      slugKey: "title",
      layout: [
        col("cc_m", 12, [{
          id: "cc_s1",
          title: "Story Chapter & 3D Hotspots",
          rows: [
            [[4, txt("cc_t", "Title / Headline 1", "title", { required: true, show_column: true })], [4, txt("cc_h2", "Headline 2", "headline_2", { show_column: true })], [2, txt("cc_n", "Number", "num", { show_column: true })], [2, num("cc_ord", "Order", "sort_order", { default_value: "1" })]],
            [[6, txt("cc_ey", "Eyebrow Label", "eyebrow")], [3, txt("cc_sm", "Scan Main Label", "scan_main")], [3, txt("cc_ss", "Scan Sub Label", "scan_sub")]],
            [[12, area("cc_b", "Chapter Body Copy", "body")]],
            [[4, txt("cc_hp1t", "Hotspot 1 Title", "hotspot_1_title")], [5, txt("cc_hp1d", "Hotspot 1 Desc", "hotspot_1_desc")], [3, txt("cc_hp1p", "Hotspot 1 Pos (x,y,z)", "hotspot_1_pos")]],
            [[4, txt("cc_hp2t", "Hotspot 2 Title", "hotspot_2_title")], [5, txt("cc_hp2d", "Hotspot 2 Desc", "hotspot_2_desc")], [3, txt("cc_hp2p", "Hotspot 2 Pos (x,y,z)", "hotspot_2_pos")]],
            [[4, txt("cc_hp3t", "Hotspot 3 Title", "hotspot_3_title")], [5, txt("cc_hp3d", "Hotspot 3 Desc", "hotspot_3_desc")], [3, txt("cc_hp3p", "Hotspot 3 Pos (x,y,z)", "hotspot_3_pos")]],
          ],
        }]),
      ],
      records: [
        { values: { title: "BUILT TO", headline_2: "PROTECT", num: "01", eyebrow: "— CHAPTER 01 — THE BAG", body: "A pillow of air cushions every chip, while a foil-lined film keeps out light and moisture until the moment you tear it open.", scan_main: "AIR-CUSHIONED", scan_sub: "FOIL-LINED • SEALED FRESH", hotspot_1_title: "HEAT-SEALED CRIMP", hotspot_1_desc: "Locks the freshness in", hotspot_1_pos: "0.68,1.48,0.05", hotspot_2_title: "FOIL-LINED FILM", hotspot_2_desc: "Blocks light & moisture", hotspot_2_pos: "-0.88,0.42,0.36", hotspot_3_title: "AIR CUSHION", hotspot_3_desc: "Keeps every chip whole", hotspot_3_pos: "-0.22,-0.78,0.52", sort_order: 1 } },
        { values: { title: "FARM TO", headline_2: "1.3MM SLICE", num: "02", eyebrow: "— CHAPTER 02 — THE POTATO", body: "Every bag begins with specially bred, high-solids potatoes harvested at peak starch, washed cool, and micro-sliced for translucent snap.", scan_main: "1.3MM CALIBRATED", scan_sub: "HIGH-SOLIDS POTATO • ZERO FILLERS", hotspot_1_title: "HIGH-STARCH CORE", hotspot_1_desc: "Creates signature light bubble crisp", hotspot_1_pos: "0.62,0.92,0.32", hotspot_2_title: "1.3MM BLADE CUT", hotspot_2_desc: "Uniform translucency & snap", hotspot_2_pos: "-0.86,-0.1,0.42", hotspot_3_title: "COLD RINSE", hotspot_3_desc: "Washes excess surface sugar", hotspot_3_pos: "0.18,-1.02,0.38", sort_order: 2 } },
        { values: { title: "GOLDEN IN", headline_2: "SECONDS", num: "03", eyebrow: "— CHAPTER 03 — THE COOK", body: "Slices dive into pure sunflower and corn oil at 180°C, flashing moisture into micro-blisters that give each chip its airy crunch.", scan_main: "180°C FLASH COOK", scan_sub: "PURE SUNFLOWER BLEND • GOLDEN POINT", hotspot_1_title: "MICRO-BLISTERS", hotspot_1_desc: "Steam escape pockets = crisp lift", hotspot_1_pos: "0.74,0.44,0.38", hotspot_2_title: "PURE OIL BATH", hotspot_2_desc: "Zero trans fats, clean mouthfeel", hotspot_2_pos: "-0.76,0.72,0.32", hotspot_3_title: "OPTICAL SORT", hotspot_3_desc: "Color-checked chip by chip", hotspot_3_pos: "-0.32,-0.94,0.42", sort_order: 3 } },
        { values: { title: "SEASONED", headline_2: "IN FLIGHT", num: "04", eyebrow: "— CHAPTER 04 — THE DUST", body: "Still warm from the fryer, chips tumble through precision seasoning drums so spices, chili dust, and herbs cling to every ridge.", scan_main: "ROTARY TUMBLE", scan_sub: "WARM ADHESION • EDGE-TO-EDGE COAT", hotspot_1_title: "MICRO-MILLED DUST", hotspot_1_desc: "Adheres smoothly on warm oil", hotspot_1_pos: "0.68,0.85,0.36", hotspot_2_title: "DOUBLE PASS", hotspot_2_desc: "Balances salt & bold top-notes", hotspot_2_pos: "-0.82,0.25,0.44", hotspot_3_title: "NITROGEN FLUSH", hotspot_3_desc: "Replaces oxygen before crimp", hotspot_3_pos: "0.12,-1.16,0.32", sort_order: 4 } },
      ],
    },
  ], resolveAsset);
}

/* ============================================================================
 * 3. WANDERLY (TOUR-TRAVEL-THIRD) SEEDS
 * ========================================================================== */

async function seedWanderly(): Promise<void> {
  const resolveAsset = createThemeAssetResolver("tour-travel-third");
  await seedModulesFromSpecs([
    {
      name: "Globe Hero Stops",
      slug: "wanderly-globe",
      icon: "globe2",
      slugKey: "title",
      layout: [
        col("wg_m", 8, [{
          id: "wg_s1",
          title: "Globe Stop",
          rows: [
            [[4, txt("wg_t", "Country / Title", "title", { required: true, show_column: true })], [4, txt("wg_c", "City", "city", { show_column: true })], [4, num("wg_ord", "Sort Order", "sort_order", { default_value: "1" })]],
            [[4, txt("wg_fs", "Font Size (cqw)", "font_size", { default_value: "21" })], [4, txt("wg_ty", "Title Y Offset (cqw)", "title_offset", { default_value: "7" })], [4, txt("wg_k", "Landmark Scale", "scale_k", { default_value: "1" })]],
            [[4, txt("wg_gk", "Ground Scale", "ground_k", { default_value: "1" })], [4, txt("wg_d", "Duration", "duration")], [4, txt("wg_p", "Price Label", "price_label")]],
          ],
        }]),
        col("wg_i", 4, [{ id: "wg_s2", title: "Landmark Cutout", rows: [[[12, img("wg_img", "Landmark PNG/WebP", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "France", city: "Paris", font_size: "21", title_offset: "7", scale_k: "1", ground_k: "1", duration: "8 days | 9 nights", price_label: "25000rs", image: "assets/images/landmark-1.webp", sort_order: 1 } },
        { values: { title: "New York", city: "New York", font_size: "16.5", title_offset: "8", scale_k: "1", ground_k: "0.65", duration: "7 days | 6 nights", price_label: "85000rs", image: "assets/images/landmark-2.webp", sort_order: 2 } },
        { values: { title: "India", city: "Agra", font_size: "31", title_offset: "0", scale_k: "0.8", ground_k: "1.4", duration: "3 days | 2 nights", price_label: "12000rs", image: "assets/images/landmark-3.webp", sort_order: 3 } },
      ],
    },
    {
      name: "Wanderly Destinations",
      slug: "wanderly-destinations",
      icon: "compass",
      slugKey: "title",
      layout: [
        col("wd_m", 8, [{
          id: "wd_s1",
          title: "Destination Card",
          rows: [
            [[5, txt("wd_t", "City Title", "title", { required: true, show_column: true })], [4, txt("wd_cn", "Country", "country", { show_column: true })], [3, txt("wd_cls", "Card Class", "css_class")]],
            [[4, txt("wd_dur", "Duration", "duration", { show_column: true })], [4, txt("wd_pr", "Card Price", "price_label", { show_column: true })], [4, txt("wd_fpr", "Explore Price", "from_label")]],
            [[8, area("wd_desc", "Description", "description")], [4, num("wd_ord", "Sort Order", "sort_order", { default_value: "1" })]],
            [[12, txt("wd_lnk", "Button Link", "link", { default_value: "#explore" })]],
          ],
        }]),
        col("wd_i", 4, [{ id: "wd_s2", title: "Destination Image", rows: [[[12, img("wd_img", "Photo", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Paris", country: "France", css_class: "paris", duration: "8 days | 9 nights", price_label: "25000rs", from_label: "From ₹25,000", description: "Experience the timeless beauty of Paris, the City of Lights.", link: "#explore", image: "assets/images/scene-3.webp", sort_order: 1 } },
        { values: { title: "New York", country: "USA", css_class: "ny", duration: "7 days | 6 nights", price_label: "85000rs", from_label: "From ₹85,000", description: "Meet Lady Liberty and the dazzling skyline of the Big Apple.", link: "#explore", image: "assets/images/scene-4.webp", sort_order: 2 } },
        { values: { title: "Agra", country: "India", css_class: "agra", duration: "3 days | 2 nights", price_label: "12000rs", from_label: "From ₹12,000", description: "Witness the Taj Mahal, the timeless symbol of love.", link: "#explore", image: "assets/images/scene-5.webp", sort_order: 3 } },
        { values: { title: "Rome", country: "Italy", css_class: "rome", duration: "6 days | 5 nights", price_label: "60000rs", from_label: "From ₹60,000", description: "Walk through ancient history around the glowing Colosseum.", link: "#explore", image: "assets/images/scene-6.webp", sort_order: 4 } },
        { values: { title: "Dubai", country: "UAE", css_class: "dubai", duration: "5 days | 4 nights", price_label: "45000rs", from_label: "From ₹45,000", description: "Sky-high towers, desert safaris and golden city nights.", link: "#explore", image: "assets/images/scene-7.webp", sort_order: 5 } },
      ],
    },
    {
      name: "Wanderly Counters",
      slug: "wanderly-counters",
      icon: "graph-up",
      slugKey: "title",
      layout: [
        col("wc_m", 12, [{
          id: "wc_s1",
          title: "Statistic",
          rows: [[[5, txt("wc_t", "Label", "title", { required: true, show_column: true })], [3, txt("wc_v", "Target Number", "target_value", { show_column: true })], [2, txt("wc_suf", "Suffix (+ / k+)", "suffix")], [2, num("wc_ord", "Order", "sort_order", { default_value: "1" })]]],
        }]),
      ],
      records: [
        { values: { title: "Years of experience", target_value: "10", suffix: "+", sort_order: 1 } },
        { values: { title: "Happy travellers", target_value: "500", suffix: "k+", sort_order: 2 } },
        { values: { title: "Destinations covered", target_value: "120", suffix: "+", sort_order: 3 } },
        { values: { title: "Average trip rating", target_value: "4.9", suffix: "", sort_order: 4 } },
      ],
    },
    {
      name: "Wanderly Journey Steps",
      slug: "wanderly-steps",
      icon: "signpost-split",
      slugKey: "title",
      layout: [
        col("ws_m", 12, [{
          id: "ws_s1",
          title: "Journey Step",
          rows: [
            [[5, txt("ws_t", "Title", "title", { required: true, show_column: true })], [3, txt("ws_n", "Step Number", "step_number", { show_column: true })], [2, txt("ws_top", "Curve Top %", "top_pct")], [2, num("ws_ord", "Order", "sort_order", { default_value: "1" })]],
            [[12, area("ws_d", "Description", "description")]],
          ],
        }]),
      ],
      records: [
        { values: { title: "Tell us your dream", step_number: "1", top_pct: "74.83%", description: "Share where you want to go, your dates and your budget.", sort_order: 1 } },
        { values: { title: "We craft the plan", step_number: "2", top_pct: "33.50%", description: "Flights, stays and local experiences, hand-picked and priced upfront.", sort_order: 2 } },
        { values: { title: "You pack and fly", step_number: "3", top_pct: "54.17%", description: "Everything is booked and waiting in your inbox before you leave.", sort_order: 3 } },
        { values: { title: "We stay with you", step_number: "4", top_pct: "66.33%", description: "Our team is one message away until you are back home.", sort_order: 4 } },
      ],
    },
  ], resolveAsset);
}

/* ============================================================================
 * 4. TRAVEL (FINVOY GLOBAL) SEEDS
 * ========================================================================== */

async function seedTravel(): Promise<void> {
  const resolveAsset = createThemeAssetResolver("travel");

  await ensureCategories("tour", [
    { name: "Cruises", slug: "cruises", isFeatured: true, imagePath: "assets/img/category/category_1_1.webp" },
    { name: "Hiking", slug: "hiking", isFeatured: true, imagePath: "assets/img/category/category_1_2.webp" },
    { name: "Airbirds", slug: "airbirds", isFeatured: true, imagePath: "assets/img/category/category_1_3.webp" },
    { name: "Wildlife", slug: "wildlife", isFeatured: true, imagePath: "assets/img/category/category_1_4.webp" },
    { name: "Walking", slug: "walking", isFeatured: true, imagePath: "assets/img/category/category_1_5.webp" },
  ], resolveAsset);

  await ensureCategories("blog", [
    { name: "Destinations", slug: "destinations", isFeatured: true, imagePath: "assets/img/blog/blog_1_1.webp" },
    { name: "Travel Tips", slug: "travel-tips", imagePath: "assets/img/blog/blog_1_2.webp" },
    { name: "Culture & Heritage", slug: "culture-heritage", imagePath: "assets/img/blog/blog_1_3.webp" },
  ], resolveAsset);

  await ensureBrands([
    { name: "SkyWay Airlines", slug: "skyway-airlines", imagePath: "assets/img/brand/brand_1_1.svg" },
    { name: "Voyage Club", slug: "voyage-club", imagePath: "assets/img/brand/brand_1_2.svg" },
    { name: "Grand Resorts", slug: "grand-resorts", imagePath: "assets/img/brand/brand_1_3.svg" },
    { name: "Horizon Cruises", slug: "horizon-cruises", imagePath: "assets/img/brand/brand_1_4.svg" },
    { name: "Alpine Trails", slug: "alpine-trails", imagePath: "assets/img/brand/brand_1_5.svg" },
    { name: "Meridian Concierge", slug: "meridian-concierge", imagePath: "assets/img/brand/brand_1_6.svg" },
    { name: "AeroPass", slug: "aeropass", imagePath: "assets/img/brand/brand_1_7.svg" },
    { name: "TerraSafaris", slug: "terrasafaris", imagePath: "assets/img/brand/brand_1_8.svg" },
  ], resolveAsset);

  await ensureSlider({
    slug: "hero-slider",
    name: "Homepage Hero Slider",
    slides: [
      { heading: "Explore The World With Finvoy Global", description: "Welcome To Finvoy Global", link: "/tour", imagePath: "assets/img/hero/hero_bg_1_1.webp", altText: "Finvoy Global Mountain Escape" },
      { heading: "Fly To Your Dream Destinations", description: "Exclusive Travel Deals & Rewards", link: "/tour", imagePath: "assets/img/hero/hero_bg_1_2.webp", altText: "Luxury Island Retreat" },
      { heading: "Seamless Journeys Across India & Beyond", description: "Curated Getaways For Every Season", link: "/service", imagePath: "assets/img/hero/hero_bg_1_3.webp", altText: "Scenic Valley Panorama" },
    ],
  }, resolveAsset);

  await ensureFaq({
    slug: "travel-faq",
    title: "Frequently Asked Questions",
    items: [
      { question: "How do I book a holiday package or flight with Finvoy Global?", answer: "Browse our curated holiday packages or destinations, choose your preferred package, and submit a booking request online via our Contact Us page. Our travel specialists confirm availability and final arrangements promptly." },
      { question: "What travel services does Finvoy Global offer?", answer: "Finvoy Global offers domestic and international flight bookings, verified hotel stays, curated holiday packages, train ticket bookings, intercity bus tickets, cab transfers, and 24x7 travel support." },
      { question: "Can I customize my travel itinerary and hotel category?", answer: "Yes. Whether you are planning a family vacation, honeymoon, solo adventure, or corporate trip, Finvoy Global builds personalized itineraries aligned with your dates, star-category hotels, and budget." },
      { question: "How do Finvoy Global deals and rewards work?", answer: "Watch our exclusive offers on flights, verified hotels, and holiday packages to unlock seasonal discounts and priority upgrades on eligible bookings." },
      { question: "Are hotels verified and airport transfers included?", answer: "Yes. Every property partnered with Finvoy Global is verified for comfort and safety, and our packages include airport pickups and private sightseeing transfers." },
      { question: "Does Finvoy Global assist with visas for international trips?", answer: "We provide complete visa guidance and documentation checklists for Dubai, UAE, Schengen, Singapore, Thailand, and island getaways." },
    ],
  });

  await ensureForm({
    name: "Contact Inquiry Form",
    slug: "contact",
    successMessage: "Thank you! Our travel advisor will get back to you within 2 hours.",
    fields: [
      { type: "text", name: "name", label: "Your Name", placeholder: "Enter full name", required: true, width: 6 },
      { type: "email", name: "email", label: "Email Address", placeholder: "you@example.com", required: true, width: 6 },
      { type: "tel", name: "phone", label: "Phone / WhatsApp", placeholder: "+91 98765 43210", required: true, width: 6 },
      { type: "text", name: "destination", label: "Preferred Destination", placeholder: "e.g., Maldives, Dubai, Kashmir", width: 6 },
      { type: "textarea", name: "message", label: "Trip Details & Dates", placeholder: "Tell us your travel dates and number of travellers...", rows: 4, width: 12 },
      { type: "submit", name: "submit", label: "Send Inquiry", value: "Send Inquiry", width: 12 },
    ],
  });

  await ensureBlogs([
    {
      name: "10 Reasons Why You Should Visit the Swiss Alps This Season",
      slug: "10-reasons-visit-swiss-alps",
      content: "<p>Glacier-fed valleys, scenic panoramic trains, and timber chalet villages await across Switzerland every season of the year.</p><p>Whether you prefer gentle lakeside walks or high mountain cableways, planning transfers in advance makes alpine travel effortless.</p>",
      categorySlugs: ["destinations", "travel-tips"],
      imagePath: "assets/img/blog/blog_1_1.webp",
      featured: true,
    },
    {
      name: "How to Plan a Stress-Free Island Honeymoon in the Maldives",
      slug: "plan-maldives-island-honeymoon",
      content: "<p>From speedboat vs seaplane transfers to all-inclusive water villa meal plans, here is everything couples should know before booking.</p>",
      categorySlugs: ["destinations"],
      imagePath: "assets/img/blog/blog_1_2.webp",
      featured: true,
    },
    {
      name: "Essential Visa & Packing Checklist for International Family Trips",
      slug: "visa-packing-checklist-international-trips",
      content: "<p>Keep passports, travel insurance, forex cards, and confirmed hotel vouchers organized across your family itinerary.</p>",
      categorySlugs: ["travel-tips", "culture-heritage"],
      imagePath: "assets/img/blog/blog_1_3.webp",
      featured: true,
    },
  ], resolveAsset);

  await seedModulesFromSpecs([
    {
      name: "Destinations",
      slug: "destinations",
      icon: "pin-map",
      slugKey: "title",
      publicPage: true,
      layout: [
        col("td_m", 8, [{
          id: "td_s1",
          title: "Destination Details",
          rows: [
            [[6, txt("td_t", "Destination Name", "title", { required: true, show_column: true })], [6, txt("td_lc", "Listing Label", "listing_count", { show_column: true })]],
            [[4, txt("td_pr", "Starting Price", "price", { show_column: true })], [4, txt("td_dur", "Typical Stay", "duration")], [4, txt("td_rat", "Rating", "rating", { default_value: "4.8" })]],
            [[12, area("td_ex", "Overview", "excerpt")]],
            [[12, num("td_ord", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        }]),
        col("td_i", 4, [{ id: "td_s2", title: "Featured Photo", rows: [[[12, img("td_img", "Photo", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Maldives", listing_count: "15 Listing", price: "980", duration: "5 Days", rating: "4.9", excerpt: "Turquoise lagoons, private water villas and reef snorkelling.", image: "assets/img/destination/destination_1_1.webp", sort_order: 1 } },
        { values: { title: "Thailand", listing_count: "22 Listing", price: "650", duration: "6 Days", rating: "4.8", excerpt: "Limestone bays, floating markets and vibrant island hopping.", image: "assets/img/destination/destination_1_2.webp", sort_order: 2 } },
        { values: { title: "Belgium", listing_count: "18 Listing", price: "890", duration: "5 Days", rating: "4.7", excerpt: "Medieval canals, cathedral squares and culinary walking tours.", image: "assets/img/destination/destination_1_3.webp", sort_order: 3 } },
        { values: { title: "Island Cruises", listing_count: "25 Listing", price: "1120", duration: "7 Days", rating: "4.9", excerpt: "Mediterranean & tropical voyages with shore excursions.", image: "assets/img/destination/destination_1_4.webp", sort_order: 4 } },
        { values: { title: "Dubai", listing_count: "19 Listing", price: "790", duration: "5 Days", rating: "4.8", excerpt: "Golden dunes, waterfront promenades and iconic skyscrapers.", image: "assets/img/destination/destination_1_5.webp", sort_order: 5 } },
      ],
    },
    {
      name: "Tours",
      slug: "tours",
      icon: "suitcase",
      slugKey: "title",
      publicPage: true,
      layout: [
        col("tt_m", 8, [{
          id: "tt_s1",
          title: "Tour Package",
          rows: [
            [[8, txt("tt_t", "Tour Title", "title", { required: true, show_column: true })], [4, txt("tt_loc", "Location", "location", { show_column: true })]],
            [[4, txt("tt_pr", "Price", "price", { show_column: true })], [4, txt("tt_dur", "Duration", "duration", { show_column: true })], [4, txt("tt_rat", "Rating", "rating", { default_value: "4.8" })]],
            [[12, area("tt_d", "Description", "description")]],
            [[12, num("tt_ord", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        }]),
        col("tt_i", 4, [{ id: "tt_s2", title: "Cover Photo", rows: [[[12, img("tt_img", "Tour Image", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Greece Tour Package", location: "Santorini & Athens", price: "980", duration: "7 Days", rating: "4.9", description: "Whitewashed cliffside villages, Aegean sunsets and guided acropolis walks.", image: "assets/img/tour/tour_box_1.webp", sort_order: 1 } },
        { values: { title: "Switzerland Alpine Escape", location: "Zurich · Lucerne · Interlaken", price: "1250", duration: "6 Days", rating: "4.9", description: "Mountain cogwheel railways, glacial lakes and scenic Swiss passes.", image: "assets/img/tour/tour_box_2.webp", sort_order: 2 } },
        { values: { title: "Bali Lagoon & Temple Retreat", location: "Ubud · Seminyak · Nusa Penida", price: "760", duration: "5 Days", rating: "4.8", description: "Emerald rice terraces, cliffside sea temples and boutique resorts.", image: "assets/img/tour/tour_box_5.webp", sort_order: 3 } },
        { values: { title: "Dubai Skyline & Desert", location: "Dubai & Abu Dhabi", price: "840", duration: "5 Days", rating: "4.8", description: "Burj Khalifa deck, evening desert safari and Dhow marina dinner.", image: "assets/img/tour/tour_box_6.webp", sort_order: 4 } },
        { values: { title: "Maldives Overwater Escape", location: "Male Atoll", price: "1390", duration: "4 Days", rating: "5.0", description: "Overwater bungalow stay with speedboat transfers and coral snorkeling.", image: "assets/img/tour/tour_box_7.webp", sort_order: 5 } },
        { values: { title: "Kerala Backwater Trail", location: "Munnar · Alleppey · Kochi", price: "540", duration: "5 Days", rating: "4.9", description: "Tea plantations, spice hills and a private houseboat overnight.", image: "assets/img/tour/tour_box_8.webp", sort_order: 6 } },
      ],
    },
    {
      name: "Services",
      slug: "services",
      icon: "briefcase",
      slugKey: "title",
      publicPage: true,
      layout: [
        col("ts_m", 8, [{
          id: "ts_s1",
          title: "Service Item",
          rows: [
            [[6, txt("ts_t", "Service Name", "title", { required: true, show_column: true })], [6, txt("ts_lc", "Sub-label", "listing_count", { show_column: true })]],
            [[8, area("ts_d", "Description", "description")], [4, num("ts_ord", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        }]),
        col("ts_i", 4, [{ id: "ts_s2", title: "Image", rows: [[[12, img("ts_img", "Photo", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Photo Shoot", listing_count: "20 Listing", description: "Curated destination photography sessions with local creators.", image: "assets/img/destination/destination_4_1.webp", sort_order: 1 } },
        { values: { title: "Tour Guide", listing_count: "24 Listing", description: "Licensed multilingual local guides across top heritage cities.", image: "assets/img/destination/destination_4_2.webp", sort_order: 2 } },
        { values: { title: "Cozy Event", listing_count: "15 Listing", description: "Destination celebrations, anniversaries and private dinners.", image: "assets/img/destination/destination_4_3.webp", sort_order: 3 } },
        { values: { title: "Custom Packages", listing_count: "32 Listing", description: "Tailor-made holidays built around flights, visas and checked stays.", image: "assets/img/destination/destination_4_4.webp", sort_order: 4 } },
      ],
    },
    {
      name: "Tour Guides",
      slug: "tour-guides",
      icon: "person-badge",
      slugKey: "title",
      layout: [
        col("tg_m", 8, [{
          id: "tg_s1",
          title: "Guide Profile",
          rows: [
            [[6, txt("tg_t", "Full Name", "title", { required: true, show_column: true })], [6, txt("tg_des", "Role / Designation", "designation", { show_column: true })]],
            [[6, txt("tg_fb", "Facebook URL", "facebook")], [6, txt("tg_ig", "Instagram URL", "instagram")]],
            [[4, txt("tg_tw", "Twitter URL", "twitter")], [4, txt("tg_li", "LinkedIn URL", "linkedin")], [4, num("tg_ord", "Sort Order", "sort_order", { default_value: "1" })]],
          ],
        }]),
        col("tg_i", 4, [{ id: "tg_s2", title: "Portrait", rows: [[[12, img("tg_img", "Portrait Photo", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Jacob Jones", designation: "Senior Tourist Guide", facebook: "https://facebook.com/", instagram: "https://instagram.com/", twitter: "https://twitter.com/", linkedin: "https://linkedin.com/", image: "assets/img/team/team_1_1.webp", sort_order: 1 } },
        { values: { title: "Jane Cooper", designation: "Alpine Trek Leader", facebook: "https://facebook.com/", instagram: "https://instagram.com/", twitter: "https://twitter.com/", linkedin: "https://linkedin.com/", image: "assets/img/team/team_1_2.webp", sort_order: 2 } },
        { values: { title: "Guy Hawkins", designation: "Heritage Specialist", facebook: "https://facebook.com/", instagram: "https://instagram.com/", twitter: "https://twitter.com/", linkedin: "https://linkedin.com/", image: "assets/img/team/team_1_3.webp", sort_order: 3 } },
        { values: { title: "Esther Howard", designation: "Luxury Travel Concierge", facebook: "https://facebook.com/", instagram: "https://instagram.com/", twitter: "https://twitter.com/", linkedin: "https://linkedin.com/", image: "assets/img/team/team_1_4.webp", sort_order: 4 } },
      ],
    },
    {
      name: "Testimonials",
      slug: "testimonials",
      icon: "chat-quote",
      slugKey: "title",
      layout: [
        col("tm_m", 8, [{
          id: "tm_s1",
          title: "Client Review",
          rows: [
            [[5, txt("tm_t", "Client Name", "title", { required: true, show_column: true })], [5, txt("tm_des", "Trip / Title", "designation", { show_column: true })], [2, num("tm_ord", "Order", "sort_order", { default_value: "1" })]],
            [[12, area("tm_q", "Review Quote", "quote", { required: true })]],
          ],
        }]),
        col("tm_i", 4, [{ id: "tm_s2", title: "Avatar", rows: [[[12, img("tm_img", "Photo", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Maria Doe", designation: "Traveller", quote: "Every detail of our itinerary was curated seamlessly. From airport transfers to guided walks, Finvoy Global made our trip unforgettable.", image: "assets/img/testimonial/testi_1_1.webp", sort_order: 1 } },
        { values: { title: "Angelina Rose", designation: "Honeymoon Guest", quote: "Our Bali villa upgrades and private sunset excursions exceeded expectations. Having 24/7 concierge support gave us total peace of mind.", image: "assets/img/testimonial/testi_1_2.webp", sort_order: 2 } },
        { values: { title: "Aarav Mehta", designation: "Family Group", quote: "Booked a 10-member Europe & Swiss tour. Hotels, rail passes, and sightseeing ran like clockwork with zero hidden fees.", image: "assets/img/testimonial/testi_4_1.webp", sort_order: 3 } },
      ],
    },
    {
      name: "Gallery Items",
      slug: "gallery-items",
      icon: "images",
      slugKey: "title",
      layout: [
        col("gi_m", 8, [{ id: "gi_s1", title: "Gallery Shot", rows: [[[8, txt("gi_t", "Title", "title", { required: true, show_column: true })], [4, num("gi_o", "Order", "sort_order", { default_value: "1" })]]] }]),
        col("gi_i", 4, [{ id: "gi_s2", title: "Photo", rows: [[[12, img("gi_img", "Image", "image", { show_column: true })]]] }]),
      ],
      records: [1, 2, 3, 4, 5, 6, 7].map((n) => ({
        values: { title: `Travel Memory ${n}`, image: `assets/img/gallery/gallery_1_${n}.webp`, sort_order: n },
      })),
    },
  ], resolveAsset);
}

/* ============================================================================
 * 5. FLYROOTS EXTRA SEEDS (Hero Slides, Themes, Airlines, FAQ, Contact Form)
 * ========================================================================== */

async function seedFlyrootsAll(): Promise<void> {
  await seedFlyrootsModules();
  const resolveAsset = createThemeAssetResolver("flyroots");

  await seedModulesFromSpecs([
    {
      name: "Hero Slides",
      slug: "flyroots-hero-slides",
      icon: "window-fullscreen",
      slugKey: "title",
      layout: [
        col("fhs_m", 8, [{
          id: "fhs_s1",
          title: "Hero Slide",
          rows: [
            [[5, txt("fhs_t", "Destination Word", "title", { required: true, show_column: true })], [4, txt("fhs_bp", "Background Position", "bg_position", { default_value: "center 35%" })], [3, num("fhs_ord", "Order", "sort_order", { default_value: "1" })]],
            [[4, txt("fhs_base", "Cutout Baseline", "base_ratio", { default_value: ".11" })], [4, tog("fhs_fix", "Fixed Top Word Style", "is_fixed")], [4, txt("fhs_cls", "Slide Extra Class", "slide_class")]],
          ],
        }]),
        col("fhs_i", 4, [{
          id: "fhs_s2",
          title: "Layered Visuals",
          rows: [
            [[12, img("fhs_bg", "Background Image", "image", { show_column: true })]],
            [[12, img("fhs_cut", "Foreground Cutout PNG/WebP", "cutout")]],
          ],
        }]),
      ],
      records: [
        { values: { title: "Georgia", bg_position: "center 35%", base_ratio: ".11", is_fixed: false, slide_class: "", image: "assets/images/georgia-bg.webp", cutout: "assets/images/hilltop.webp", sort_order: 1 } },
        { values: { title: "ITALY", bg_position: "center 30%", base_ratio: ".11", is_fixed: true, slide_class: "slide-italy", image: "assets/images/Italy-bg.webp", cutout: "assets/images/isolated-roman-colosseum-cutout.webp", sort_order: 2 } },
      ],
    },
    {
      name: "Holiday Themes",
      slug: "flyroots-themes",
      icon: "grid",
      slugKey: "title",
      layout: [
        col("ft_m", 8, [{
          id: "ft_s1",
          title: "Theme Tile",
          rows: [
            [[5, txt("ft_t", "Theme Name", "title", { required: true, show_column: true })], [4, txt("ft_k", "Packages Label", "caption", { show_column: true })], [3, num("ft_o", "Order", "sort_order", { default_value: "1" })]],
            [[12, txt("ft_l", "Filter URL", "link", { default_value: "/packages" })]],
          ],
        }]),
        col("ft_i", 4, [{ id: "ft_s2", title: "Theme Photo", rows: [[[12, img("ft_img", "Photo", "image", { show_column: true })]]] }]),
      ],
      records: [
        { values: { title: "Beaches & Islands", caption: "18 Packages", link: "/packages?theme=beach", image: "assets/images/places/beach.webp", sort_order: 1 } },
        { values: { title: "Snow & Mountains", caption: "24 Packages", link: "/packages?theme=mountain", image: "assets/images/places/manali.webp", sort_order: 2 } },
        { values: { title: "Adventure & Treks", caption: "14 Packages", link: "/packages?theme=adventure", image: "assets/images/places/adventure.webp", sort_order: 3 } },
        { values: { title: "Heritage & Temples", caption: "16 Packages", link: "/packages?theme=culture", image: "assets/images/places/temples.webp", sort_order: 4 } },
      ],
    },
  ], resolveAsset);

  await ensureBrands([
    { name: "IndiGo", slug: "indigo" },
    { name: "Air India", slug: "air-india" },
    { name: "Emirates", slug: "emirates" },
    { name: "Qatar Airways", slug: "qatar-airways" },
    { name: "Air India Express", slug: "air-india-express" },
    { name: "Etihad", slug: "etihad" },
    { name: "Thai AirAsia", slug: "thai-airasia" },
    { name: "Malaysia Airlines", slug: "malaysia-airlines" },
    { name: "Akasa Air", slug: "akasa-air" },
    { name: "Singapore Airlines", slug: "singapore-airlines" },
  ], resolveAsset);

  await ensureFaq({
    slug: "flyroots-faq",
    title: "Flights & Hotels FAQ",
    items: [
      { question: "Do you charge a fee for booking flights?", answer: "No. You pay the airline fare and taxes only. For hotels the price we quote already includes everything." },
      { question: "Can you book group or family tickets together?", answer: "Yes. For groups of 9 or more we ask the airline for a group fare, which is often cheaper and lets you change names later." },
      { question: "What if my flight is cancelled or rescheduled?", answer: "Call or message us. We rebook you on the next suitable flight and handle the refund or credit with the airline." },
      { question: "Can I book only a hotel without a flight?", answer: "Of course. Switch the form above to Hotel, fill in the city and dates and we send you checked options." },
      { question: "Do you help with visas for international trips?", answer: "Yes, we handle tourist visas for Dubai, Thailand, Bali, Singapore, Georgia and more along with your tickets." },
    ],
  });

  await ensureForm({
    name: "Flyroots Trip Inquiry",
    slug: "contact",
    successMessage: "Thanks! Our team will send you custom options within 1 hour.",
    fields: [
      { type: "text", name: "name", label: "Full Name", required: true, width: 6 },
      { type: "tel", name: "phone", label: "WhatsApp / Phone", required: true, width: 6 },
      { type: "email", name: "email", label: "Email Address", width: 6 },
      { type: "text", name: "destination", label: "Where would you like to go?", width: 6 },
      { type: "textarea", name: "message", label: "Travel Dates, Travellers & Preferences", rows: 4, width: 12 },
      { type: "submit", name: "submit", label: "Request Quote", value: "Request Quote", width: 12 },
    ],
  });
}

/* ============================================================================
 * PUBLIC ORCHESTRATOR
 * ========================================================================== */

/* ============================================================================
 * 6. MAGIC TEETH CLEANER SEEDS (Product + Custom Fields + 5 Modules + FAQ + Form)
 * ========================================================================== */

async function seedMagicTeethCleaner(): Promise<void> {
  const resolveAsset = createThemeAssetResolver("magic-teeth-cleaner");

  await ensureCustomFieldGroup({
    name: "Magic Teeth Product Details",
    slug: "magic-teeth-product-details",
    module: "products",
    fields: [
      { label: "Tagline", name: "tagline", type: "text", defaultValue: "Whiter Teeth • Fresher Breath • Better Smile" },
      { label: "Short Label", name: "short_label", type: "text", defaultValue: "Pack of 1" },
      { label: "Pack Subtitle", name: "pack_subtitle", type: "text", defaultValue: "1 × 2ml Bottle + Bamboo Brush" },
      { label: "Pack Badge", name: "pack_badge", type: "text", defaultValue: "Starter Pack" },
      { label: "Net Weight", name: "net_weight", type: "text", defaultValue: "2ml" },
      { label: "Net Weight Display", name: "net_wt_label", type: "text", defaultValue: "NET WT. 2 ml (+ Bamboo Brush)" },
      { label: "SKU Code", name: "sku", type: "text", defaultValue: "MTC-2ML-P1" },
      {
        label: "Formula Label Statement",
        name: "formula_statement",
        type: "text",
        defaultValue: "100% Natural Formula (as printed on product packaging)",
      },
      { label: "Contact Person", name: "contact_person", type: "text", defaultValue: "Manish Patidar" },
      { label: "Support Phone", name: "support_phone", type: "text", defaultValue: "+91 83052 23355" },
      { label: "WhatsApp Number (digits)", name: "whatsapp_number", type: "text", defaultValue: "918305223355" },
      { label: "Support Email", name: "support_email", type: "text", defaultValue: "support@magicteethcleaner.example" },
      {
        label: "Support Address",
        name: "support_address",
        type: "textarea",
        defaultValue: "301 Amar Tower, Infront of Sayaji Hotel, Indore – 452010",
      },
      {
        label: "Support Hours",
        name: "support_hours",
        type: "text",
        defaultValue: "Monday – Saturday, 10:00 AM – 7:00 PM IST",
      },
      {
        label: "Google Maps Embed URL",
        name: "google_maps_embed_url",
        type: "textarea",
        defaultValue:
          "https://maps.google.com/maps?q=Amar%20Tower%2C%20Sayaji%20Hotel%2C%20Indore%20452010&t=&z=16&ie=UTF8&iwloc=&output=embed",
      },
      {
        label: "Google Maps Link URL",
        name: "google_maps_link_url",
        type: "text",
        defaultValue: "https://www.google.com/maps/search/?api=1&query=Amar+Tower+Sayaji+Hotel+Indore+452010",
      },
      { label: "Verified Ingredients (one per line)", name: "verified_ingredients", type: "textarea", defaultValue: "" },
      {
        label: "Ingredients Disclosure Note",
        name: "verified_ingredients_note",
        type: "textarea",
        defaultValue:
          "Packaging indicates '100% Natural Formula'. Detailed verified ingredient listing will appear here once finalized manufacturer ingredient documentation is added in Product Custom Fields.",
      },
      {
        label: "Directions Packaging Guidance",
        name: "directions_label_guidance",
        type: "text",
        defaultValue: "Safe & Gentle — For daily use (printed on packaging).",
      },
      { label: "Verified Directions Steps (one per line)", name: "verified_directions", type: "textarea", defaultValue: "" },
      {
        label: "Directions Disclosure Note",
        name: "verified_directions_note",
        type: "textarea",
        defaultValue:
          "Always follow the verified usage instructions printed on your delivered Magic Teeth Cleaner 2ml packaging or insert. Need assistance before ordering? Reach out to our customer care team via WhatsApp or phone.",
      },
      { label: "Razorpay Key ID (optional)", name: "razorpay_key_id", type: "text", defaultValue: "" },
    ],
  });

  const { bySlug } = await ensureCategories(
    "product",
    [{ name: "Oral Care", slug: "oral-care", isFeatured: true, imagePath: "assets/images/bottle-main.webp" }],
    resolveAsset,
  );

  await ensureProducts(
    [
      {
        name: "Magic Teeth Cleaner – 2ml (Pack of 1)",
        slug: "magic-teeth-cleaner-2ml",
        sku: "MTC-2ML-P1",
        price: 999,
        mrp: 999,
        featured: true,
        hot: true,
        trending: true,
        recommended: true,
        categorySlugs: ["oral-care"],
        imagePath: "assets/images/bottle-main.webp",
        galleryPaths: [
          "assets/images/bottle-main.webp",
          "assets/images/box-packaging.webp",
          "assets/images/combo-2-pack.webp",
          "assets/images/combo-3-pack.webp",
          "assets/images/bamboo-brush.webp",
          "assets/images/bottle-label-detail.webp",
          "assets/images/box-side-panel.webp",
        ],
        shortDescription:
          "Sealed 2ml glass bottle of Magic Teeth Cleaner paired with an engraved Bamboo Toothbrush. Ideal for gentle daily oral care and stain control.",
        description:
          "Magic Teeth Cleaner (2ml) is a concentrated gentle dental-care solution packaged in a clear 2ml glass bottle with 1 engraved Bamboo Toothbrush. Formulated to support everyday smile care, it helps lift surface stains while promoting fresh breath.",
        customFields: {
          tagline: "Whiter Teeth • Fresher Breath • Better Smile",
          short_label: "Pack of 1",
          pack_subtitle: "1 × 2ml Bottle + Bamboo Brush",
          pack_badge: "Starter Pack",
          net_weight: "2ml",
          net_wt_label: "NET WT. 2 ml (+ Bamboo Brush)",
          sku: "MTC-2ML-P1",
          formula_statement: "100% Natural Formula (as printed on product packaging)",
          contact_person: "Manish Patidar",
          support_phone: "+91 83052 23355",
          whatsapp_number: "918305223355",
          support_email: "support@magicteethcleaner.example",
          support_address: "301 Amar Tower, Infront of Sayaji Hotel, Indore – 452010",
          support_hours: "Monday – Saturday, 10:00 AM – 7:00 PM IST",
          google_maps_embed_url:
            "https://maps.google.com/maps?q=Amar%20Tower%2C%20Sayaji%20Hotel%2C%20Indore%20452010&t=&z=16&ie=UTF8&iwloc=&output=embed",
          google_maps_link_url:
            "https://www.google.com/maps/search/?api=1&query=Amar+Tower+Sayaji+Hotel+Indore+452010",
          verified_ingredients: "",
          verified_ingredients_note:
            "Packaging indicates '100% Natural Formula'. Detailed verified ingredient listing will appear here once finalized manufacturer ingredient documentation is added in Product Custom Fields.",
          directions_label_guidance: "Safe & Gentle — For daily use (printed on packaging).",
          verified_directions: "",
          verified_directions_note:
            "Always follow the verified usage instructions printed on your delivered Magic Teeth Cleaner 2ml packaging or insert. Need assistance before ordering? Reach out to our customer care team via WhatsApp or phone.",
          razorpay_key_id: "",
        },
      },
      {
        name: "Magic Teeth Cleaner – 2ml Combo of 2 (+ Brush)",
        slug: "magic-teeth-cleaner-2ml-combo-2",
        sku: "MTC-2ML-P2",
        price: 1799,
        mrp: 1998,
        featured: true,
        hot: true,
        trending: true,
        recommended: true,
        categorySlugs: ["oral-care"],
        imagePath: "assets/images/combo-2-pack.webp",
        galleryPaths: [
          "assets/images/combo-2-pack.webp",
          "assets/images/bottle-main.webp",
          "assets/images/box-packaging.webp",
        ],
        shortDescription:
          "Two sealed 2ml Magic Teeth Cleaner bottles bundled with a Bamboo Toothbrush at ₹1,799 — save ₹199.",
        description:
          "Combo Pack of 2 sealed 2ml Magic Teeth Cleaner bottles paired with an engraved Bamboo Toothbrush. Great for couples or extended daily care with ₹199 instant savings.",
        customFields: {
          tagline: "Whiter Teeth • Fresher Breath • Better Smile",
          short_label: "Combo of 2",
          pack_subtitle: "2 × 2ml Bottles + Bamboo Brush",
          pack_badge: "Save ₹199",
          net_weight: "2 × 2ml",
          net_wt_label: "2 × 2 ml Bottles (+ Bamboo Brush)",
          sku: "MTC-2ML-P2",
        },
      },
      {
        name: "Magic Teeth Cleaner – 2ml Combo of 3 (+ Brush)",
        slug: "magic-teeth-cleaner-2ml-combo-3",
        sku: "MTC-2ML-P3",
        price: 2499,
        mrp: 2997,
        featured: true,
        hot: true,
        trending: true,
        recommended: true,
        categorySlugs: ["oral-care"],
        imagePath: "assets/images/combo-3-pack.webp",
        galleryPaths: [
          "assets/images/combo-3-pack.webp",
          "assets/images/bottle-main.webp",
          "assets/images/box-packaging.webp",
        ],
        shortDescription:
          "Three sealed 2ml Magic Teeth Cleaner bottles bundled with a Bamboo Toothbrush at ₹2,499 — save ₹498 (Best Value Family Combo).",
        description:
          "Best-value family Combo Pack of 3 sealed 2ml Magic Teeth Cleaner bottles with 1 engraved Bamboo Toothbrush at ₹2,499 — enjoy ₹498 savings compared to buying single bottles.",
        customFields: {
          tagline: "Whiter Teeth • Fresher Breath • Better Smile",
          short_label: "Combo of 3",
          pack_subtitle: "3 × 2ml Bottles + Bamboo Brush",
          pack_badge: "Best Value",
          net_weight: "3 × 2ml",
          net_wt_label: "3 × 2 ml Bottles (+ Bamboo Brush)",
          sku: "MTC-2ML-P3",
        },
      },
      {
        name: "Magic Teeth Cleaner Bamboo Toothbrush",
        slug: "magic-teeth-cleaner-bamboo-brush",
        sku: "MTC-BRUSH-001",
        price: 199,
        mrp: 199,
        featured: true,
        hot: false,
        trending: true,
        recommended: true,
        categorySlugs: ["oral-care"],
        imagePath: "assets/images/bamboo-brush.webp",
        galleryPaths: ["assets/images/bamboo-brush.webp"],
        shortDescription:
          "Engraved eco-friendly bamboo toothbrush with charcoal-infused soft bristles — ₹199 only.",
        description:
          "Ergonomic natural bamboo toothbrush featuring soft dual-tone bristles and custom 'Magic Teeth Cleaner' handle engraving. Ideal as an extra or replacement toothbrush.",
        customFields: {
          tagline: "Eco-Friendly Soft Bristles • Ergonomic Bamboo Grip",
          short_label: "Brush Only",
          pack_subtitle: "1 × Engraved Bamboo Brush",
          pack_badge: "₹199 Only",
          net_weight: "1 Brush",
          net_wt_label: "Bamboo Toothbrush Only",
          sku: "MTC-BRUSH-001",
        },
      },
    ],
    bySlug,
    resolveAsset,
  );

  await ensureFaq({
    slug: "magic-teeth-qa",
    title: "Magic Teeth Cleaner FAQs",
    items: [
      {
        question: "What is Magic Teeth Cleaner and what size does it come in?",
        answer:
          "Magic Teeth Cleaner is an everyday oral-care liquid formula designed for gentle daily use to help remove surface stains and support fresh breath. Each bottle contains 2ml (NET WT. 2 ml) in sealed retail box packaging priced at ₹999 (with Bamboo Toothbrush).",
      },
      {
        question: "What combo packs and bamboo toothbrush options are available?",
        answer:
          "You can choose Pack of 1 (2ml + brush) at ₹999, Combo of 2 (two 2ml bottles + brush) at ₹1,799 (Save ₹199), Combo of 3 (three 2ml bottles + brush) at ₹2,499 (Save ₹498), or Bamboo Toothbrush Only for ₹199.",
      },
      {
        question: "Is Magic Teeth Cleaner designed for daily use?",
        answer:
          "Yes. As indicated on the official product packaging ('Safe & Gentle — For daily use'), it is intended to complement a gentle daily oral-care routine. Always follow the manufacturer instructions printed on your product package.",
      },
      {
        question: "How can I place an order for Magic Teeth Cleaner?",
        answer:
          "Select Pack of 1 (₹999), Combo of 2 (₹1,799), Combo of 3 (₹2,499), or Bamboo Brush Only (₹199), add to cart to complete checkout, click 'Buy Now', or click 'Order on WhatsApp' (+91 83052 23355).",
      },
      {
        question: "Are online payments like Razorpay supported?",
        answer:
          "Cash on Delivery and WhatsApp-assisted UPI/order confirmation are ready immediately, and the checkout architecture supports online payments whenever enabled in Website Admin.",
      },
      {
        question: "Where can I view detailed ingredients and usage instructions?",
        answer:
          "Verified product details appear on the Product page and on the physical retail packaging. Only verified manufacturer-provided ingredients and usage directions are published on our site. Feel free to contact our support team at +91 83052 23355 if you have product questions before ordering.",
      },
    ],
  });

  await ensureForm({
    name: "Contact Us",
    slug: "contact",
    successMessage: "Thank you for reaching out! Our Alpha Lifestyle customer support team will respond shortly.",
    fields: [
      { type: "text", name: "name", label: "Full Name", placeholder: "Enter your full name", required: true, width: 12 },
      { type: "text", name: "phone", label: "Phone Number", placeholder: "+91 98765 43210", required: true, width: 6 },
      { type: "email", name: "email", label: "Email Address", placeholder: "you@example.com", required: true, width: 6 },
      {
        type: "textarea",
        name: "message",
        label: "Message",
        placeholder: "Write your question, order inquiry, or message...",
        required: true,
        rows: 5,
        width: 12,
      },
    ],
  });

  const specs: ModuleSeedSpec[] = [
    {
      name: "Trust Assurances",
      slug: "mtc-trust-strip",
      icon: "shield-check",
      slugKey: "title",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Trust Item",
            rows: [
              [[6, txt("f1", "Title", "title", { required: true, show_column: true, enable_search: true })], [6, txt("f2", "Subtitle", "subtitle", { show_column: true })]],
              [[6, txt("f3", "Icon Key (shield, bottle, whatsapp, truck)", "icon_key", { default_value: "shield" })], [6, num("f4", "Sort Order", "sort_order", { default_value: "1", show_column: true })]],
            ],
          },
        ]),
      ],
      records: [
        { values: { title: "Gentle Daily Formula", subtitle: "Designed for comfortable everyday care", icon_key: "shield", sort_order: "1" } },
        { values: { title: "2ml Bottle + Brush", subtitle: "Combos & Brush Only from ₹199", icon_key: "bottle", sort_order: "2" } },
        { values: { title: "WhatsApp Order Desk", subtitle: "Direct guidance at +91 83052 23355", icon_key: "whatsapp", sort_order: "3" } },
        { values: { title: "Pan-India Dispatch", subtitle: "COD & WhatsApp-assisted checkout", icon_key: "truck", sort_order: "4" } },
      ],
    },
    {
      name: "Oral-Care Benefits",
      slug: "mtc-benefits",
      icon: "award",
      slugKey: "title",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Benefit Card",
            rows: [
              [[12, txt("f1", "Title", "title", { required: true, show_column: true, enable_search: true })]],
              [[12, area("f2", "Description", "description")]],
              [
                [5, txt("f3", "Icon CSS Class", "icon_class", { default_value: "card__icon" })],
                [4, txt("f4", "Icon Key (sparkles, wind, leaf, clock)", "icon_key", { default_value: "sparkles" })],
                [3, num("f5", "Sort Order", "sort_order", { default_value: "1", show_column: true })],
              ],
            ],
          },
        ]),
      ],
      records: [
        {
          values: {
            title: "Helps Remove Surface Stains",
            description: "Assists in gently lifting everyday tea, coffee, and food surface stains to support natural tooth brightness.",
            icon_class: "card__icon",
            icon_key: "sparkles",
            sort_order: "1",
          },
        },
        {
          values: {
            title: "Supports Fresh Breath",
            description: "Targets odor-causing buildup for a crisp, clean mouthfeel that keeps your breath feeling refreshed.",
            icon_class: "card__icon card__icon--green",
            icon_key: "wind",
            sort_order: "2",
          },
        },
        {
          values: {
            title: "Gentle Dental-Care Formula",
            description: "Labeled 100% Natural Formula on packaging and crafted to be safe and gentle for regular daily hygiene.",
            icon_class: "card__icon",
            icon_key: "leaf",
            sort_order: "3",
          },
        },
        {
          values: {
            title: "Easy Daily-Use Experience",
            description: "Clean 2ml glass bottle and engraved Bamboo Toothbrush fit effortlessly on your bathroom shelf or inside a travel pouch.",
            icon_class: "card__icon card__icon--green",
            icon_key: "clock",
            sort_order: "4",
          },
        },
      ],
    },
    {
      name: "Features & Highlights",
      slug: "mtc-features",
      icon: "stars",
      slugKey: "title",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Feature Card",
            rows: [
              [[8, txt("f1", "Title", "title", { required: true, show_column: true, enable_search: true })], [4, txt("f2", "Section Group (home, product, why-choose)", "section_group", { default_value: "home", show_column: true })]],
              [[12, area("f3", "Description", "description")]],
              [
                [5, txt("f4", "Icon CSS Class", "icon_class", { default_value: "card__icon" })],
                [4, txt("f5", "Icon Key (tooth, herb, label, sparkles, wind, shield, tag, pack, phone)", "icon_key", { default_value: "tooth" })],
                [3, num("f6", "Sort Order", "sort_order", { default_value: "1", show_column: true })],
              ],
            ],
          },
        ]),
      ],
      records: [
        {
          values: {
            title: "Restores Natural Clean Look",
            description: "Supports cleaner-looking teeth by gently caring for daily surface buildup without aggressive grit.",
            section_group: "home",
            icon_class: "card__icon",
            icon_key: "tooth",
            sort_order: "1",
          },
        },
        {
          values: {
            title: "100% Natural Formula Label",
            description: "Clearly identified on both bottle and box packaging for customers seeking gentle botanical-focused daily care.",
            section_group: "home",
            icon_class: "card__icon card__icon--green",
            icon_key: "herb",
            sort_order: "2",
          },
        },
        {
          values: {
            title: "Sealed 2ml Glass Bottle + Brush",
            description: "Transparent 2ml glass container with crisp label inside a protective box, available with our engraved Bamboo Toothbrush.",
            section_group: "home",
            icon_class: "card__icon",
            icon_key: "label",
            sort_order: "3",
          },
        },
        {
          values: {
            title: "Surface Stain Care",
            description: "Helps diminish day-to-day surface dullness from beverages and meals for a cleaner tooth surface.",
            section_group: "product",
            icon_class: "card__icon",
            icon_key: "sparkles",
            sort_order: "1",
          },
        },
        {
          values: {
            title: "Fresh Breath Confidence",
            description: "Helps neutralize unpleasant mouth odors so your breath stays clean and welcoming.",
            section_group: "product",
            icon_class: "card__icon card__icon--green",
            icon_key: "wind",
            sort_order: "2",
          },
        },
        {
          values: {
            title: "Gentle Daily Packaging",
            description: "Sturdy 2ml transparent bottle enclosed in a labelled protective carton with engraved Bamboo Toothbrush.",
            section_group: "product",
            icon_class: "card__icon",
            icon_key: "shield",
            sort_order: "3",
          },
        },
        {
          values: {
            title: "Safe & Gentle Focus",
            description: "Formulated and labeled for gentle daily oral-care comfort without harsh sensations.",
            section_group: "why-choose",
            icon_class: "card__icon",
            icon_key: "shield",
            sort_order: "1",
          },
        },
        {
          values: {
            title: "Clear Pack & Combo Pricing",
            description: "Single 2ml pack at ₹999, save ₹199 on Combo of 2 (₹1,799), save ₹498 on Combo of 3 (₹2,499), or Bamboo Brush at ₹199.",
            section_group: "why-choose",
            icon_class: "card__icon card__icon--green",
            icon_key: "tag",
            sort_order: "2",
          },
        },
        {
          values: {
            title: "Authentic Packaging",
            description: "Crisp bottle and retail box design with clear product highlights printed right on the pack.",
            section_group: "why-choose",
            icon_class: "card__icon",
            icon_key: "pack",
            sort_order: "3",
          },
        },
        {
          values: {
            title: "Real Support Team",
            description: "Direct access to our support desk via phone, WhatsApp, and our contact page whenever you need help.",
            section_group: "why-choose",
            icon_class: "card__icon card__icon--green",
            icon_key: "phone",
            sort_order: "4",
          },
        },
      ],
    },
    {
      name: "Product Specifications",
      slug: "mtc-specs",
      icon: "list-check",
      slugKey: "spec_label",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Specification Row",
            rows: [
              [[5, txt("f1", "Specification Label", "spec_label", { required: true, show_column: true })], [5, txt("f2", "Specification Value", "spec_value", { required: true, show_column: true })], [2, num("f3", "Sort Order", "sort_order", { default_value: "1", show_column: true })]],
            ],
          },
        ]),
      ],
      records: [
        { values: { spec_label: "Product Name", spec_value: "Magic Teeth Cleaner", sort_order: "1" } },
        { values: { spec_label: "Net Volume / Size", spec_value: "2ml (NET WT. 2 ml)", sort_order: "2" } },
        { values: { spec_label: "Packs & Combo Pricing", spec_value: "1 Bottle + Brush: ₹999 • Combo of 2: ₹1,799 • Combo of 3: ₹2,499 • Brush Only: ₹199", sort_order: "3" } },
        { values: { spec_label: "Brand Tagline", spec_value: "A Cleaner Smile Every Day", sort_order: "4" } },
        { values: { spec_label: "Packaging Statement", spec_value: "100% Natural Formula • Removes Stains • Fights Bad Breath • Safe & Gentle", sort_order: "5" } },
        { values: { spec_label: "Container & Accessory", spec_value: "Clear Glass Bottle (2ml) inside Sealed Box + Engraved Bamboo Toothbrush", sort_order: "6" } },
        { values: { spec_label: "Brand / Support House", spec_value: "Alpha Lifestyle (+91 83052 23355)", sort_order: "7" } },
      ],
    },
    {
      name: "Customer Testimonials",
      slug: "mtc-testimonials",
      icon: "chat-quote",
      slugKey: "title",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Testimonial Entry",
            rows: [
              [[6, txt("f1", "Headline / Title", "title", { required: true, show_column: true, enable_search: true })], [6, txt("f2", "Badge (leave empty for live reviews)", "badge", { default_value: "Sample Review Placeholder" })]],
              [[12, area("f3", "Quote", "quote", { required: true })]],
              [
                [5, txt("f4", "Author Name", "author_name", { required: true, show_column: true })],
                [4, txt("f5", "Location / Note", "location", { show_column: true })],
                [3, num("f6", "Rating (1-5) / Order", "rating", { default_value: "5" })],
              ],
              [[12, num("f7", "Sort Order", "sort_order", { default_value: "1", show_column: true })]],
            ],
          },
        ]),
      ],
      records: [
        {
          values: {
            title: "Clean & Refreshing Daily Feel",
            badge: "Sample Review Placeholder",
            quote:
              "Sample placeholder review: Really appreciate the compact 2ml glass bottle packaging, matching bamboo brush, and gentle daily experience without harsh aftertaste.",
            author_name: "Aarav S.",
            location: "Indore, MP • Sample Preview Entry",
            rating: "5",
            sort_order: "1",
          },
        },
        {
          values: {
            title: "Easy Addition to Morning Routine",
            badge: "Sample Review Placeholder",
            quote:
              "Sample placeholder review: Breath feels noticeably fresher and ordering directly through WhatsApp support was quick and transparent.",
            author_name: "Priya M.",
            location: "Pune, MH • Sample Preview Entry",
            rating: "5",
            sort_order: "2",
          },
        },
        {
          values: {
            title: "Well Packaged & Simple to Use",
            badge: "Sample Review Placeholder",
            quote:
              "Sample placeholder review: Neat packaging with clear branding and helpful customer care when checking delivery timelines.",
            author_name: "Rohan K.",
            location: "Jaipur, RJ • Sample Preview Entry",
            rating: "5",
            sort_order: "3",
          },
        },
      ],
    },
  ];

  await seedModulesFromSpecs(specs, resolveAsset);
}

/* ============================================================================
 * 7. KODETRI PORTFOLIO SEEDS (Stats, Industries, Services, Projects, FAQ)
 * ========================================================================== */

async function seedKodetriPortfolio(): Promise<void> {
  const resolveAsset = createThemeAssetResolver("kodetri-portfolio");

  await ensureFaq({
    slug: "kodetri-qa",
    title: "Common Questions",
    items: [
      {
        question: "How do I start a website or online store?",
        answer:
          "Go to /admin/register and follow the 6 steps: enter your business name, pick Informative or E-Commerce, choose currency and region, optionally enable payments, verify your email with a 6-digit OTP, pick a theme, and launch.",
      },
      {
        question: "How does the 10-day free trial work?",
        answer:
          "New ₹399/mo Informative websites and ₹499/mo E-Commerce stores start with 10 free trial days so you can set up pages, products, and settings before billing starts.",
      },
      {
        question: "Can I use my own domain like www.myshop.com?",
        answer:
          "Yes. Every website begins on a free yourbrand.kodetri.com address, and you can connect your own domain from GoDaddy, Hostinger, or Cloudflare inside Website Admin under Custom Domains.",
      },
      {
        question: "How do I sign in and update my website later?",
        answer:
          "Open Website Admin (/admin/login), enter your email, and verify with a 6-digit OTP to edit text, photos, products, orders, and payment settings.",
      },
    ],
  });

  const specs: ModuleSeedSpec[] = [
    {
      name: "Company Highlights",
      slug: "kp-stats",
      icon: "graph-up",
      slugKey: "title",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Metric Tile",
            rows: [
              [
                [4, txt("f1", "Metric Value", "metric_value", { required: true, show_column: true })],
                [5, txt("f2", "Title", "title", { required: true, show_column: true })],
                [3, num("f3", "Sort Order", "sort_order", { default_value: "1", show_column: true })],
              ],
              [[12, txt("f4", "Subtitle", "subtitle", { show_column: true })]],
            ],
          },
        ]),
      ],
      records: [
        { values: { metric_value: "10 Days", title: "Free Trial Included", subtitle: "Test Website & Admin Panel Free", sort_order: "1" } },
        { values: { metric_value: "8+", title: "Business Categories", subtitle: "Grocery, Hospital, Pharmacy, Gym & Fashion", sort_order: "2" } },
        { values: { metric_value: "₹399", title: "Informative Sites / Mo", subtitle: "Save 17% on Annual Billing", sort_order: "3" } },
        { values: { metric_value: "₹499", title: "E-Commerce Stores / Mo", subtitle: "Full Cart, Orders & Gateways", sort_order: "4" } },
      ],
    },
    {
      name: "Business Categories",
      slug: "kp-industries",
      icon: "grid-3x3-gap",
      slugKey: "title",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Business Vertical",
            rows: [
              [
                [2, txt("f1", "Short Code", "icon_label", { default_value: "BZ", show_column: true })],
                [5, txt("f2", "Category Title", "title", { required: true, show_column: true, enable_search: true })],
                [5, txt("f3", "Plan / Type Badge", "badge", { required: true, show_column: true })],
              ],
              [
                [6, txt("f4", "Plan Summary Hint", "plan_hint")],
                [4, txt("f5", "Destination Link", "link", { default_value: "/pricing" })],
                [2, num("f6", "Sort Order", "sort_order", { default_value: "1", show_column: true })],
              ],
              [[12, area("f7", "Description", "description", { required: true })]],
            ],
          },
        ]),
      ],
      records: [
        {
          values: {
            icon_label: "GR",
            title: "Grocery & Kirana Stores",
            badge: "E-Commerce · ₹499/mo",
            description:
              "Online daily-needs supermarket with pack/weight variants, fast cart drawer, local delivery slots, and COD/UPI checkout.",
            plan_hint: "Full Storefront + Inventory",
            link: "/pricing",
            sort_order: "1",
          },
        },
        {
          values: {
            icon_label: "HS",
            title: "Hospitals & Multi-Speciality Clinics",
            badge: "Informative · ₹399/mo",
            description:
              "Doctor directory, department pages, OPD appointment inquiry forms, lab timings, and WhatsApp patient support desk.",
            plan_hint: "Informative Business Suite",
            link: "/pricing",
            sort_order: "2",
          },
        },
        {
          values: {
            icon_label: "PH",
            title: "Pharmacy & Healthcare Stores",
            badge: "Medical · ₹399–₹499",
            description:
              "Health & wellness catalog, prescription/WhatsApp order desk, verified OTC storefront, and customer portal.",
            plan_hint: "Informative or E-Commerce",
            link: "/pricing",
            sort_order: "3",
          },
        },
        {
          values: {
            icon_label: "GY",
            title: "Gyms & Fitness Studios",
            badge: "Informative · ₹399/mo",
            description:
              "Membership tier showcase, trainer profiles, transformation stories, batch timings, and free trial lead capture.",
            plan_hint: "Membership & Lead Capture",
            link: "/pricing",
            sort_order: "4",
          },
        },
        {
          values: {
            icon_label: "FS",
            title: "Fashion, Saree & Boutiques",
            badge: "E-Commerce · ₹499/mo",
            description:
              "Rich fabric & custom attributes, size/color variants, lookbook reels, wishlist, and multi-gateway prepaid checkout.",
            plan_hint: "Full Storefront + Variants",
            link: "/pricing",
            sort_order: "5",
          },
        },
        {
          values: {
            icon_label: "TR",
            title: "Travel & Tour Agencies",
            badge: "Informative · ₹399/mo",
            description:
              "Holiday package showcases, flight & hotel inquiry bars, destination guides, and automated lead tracking.",
            plan_hint: "Dynamic Tours + Inquiry CRM",
            link: "/pricing",
            sort_order: "6",
          },
        },
        {
          values: {
            icon_label: "PF",
            title: "Company Portfolios & Agencies",
            badge: "Informative · ₹399/mo",
            description:
              "High-trust service pages, dynamic case study grids, SEO metadata controls, blog posts, and client inquiry routing.",
            plan_hint: "Corporate & Studio Sites",
            link: "/pricing",
            sort_order: "7",
          },
        },
        {
          values: {
            icon_label: "CS",
            title: "Custom Platforms & Mobile Apps",
            badge: "Customised · On Request",
            description:
              "Bespoke themes, Android mobile apps, multi-branch workflows, custom ERP/CRM APIs, and dedicated engineering.",
            plan_hint: "Tailored Quote & SLA",
            link: "/contact?plan=custom",
            sort_order: "8",
          },
        },
      ],
    },
    {
      name: "Services & Solutions",
      slug: "kp-services",
      icon: "layers",
      slugKey: "title",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Service Card",
            rows: [
              [
                [6, txt("f1", "Service Title", "title", { required: true, show_column: true, enable_search: true })],
                [3, txt("f2", "Category Tag", "category_tag", { required: true, show_column: true })],
                [3, txt("f3", "Step Number", "icon_label", { default_value: "01" })],
              ],
              [[12, area("f4", "Description", "description", { required: true })]],
              [[12, num("f5", "Sort Order", "sort_order", { default_value: "1", show_column: true })]],
            ],
          },
        ]),
      ],
      records: [
        {
          values: {
            icon_label: "01",
            category_tag: "₹399/mo Informative",
            title: "Business, Hospital, Gym & Portfolio Websites",
            description:
              "Launch responsive websites for Clinics, Hospitals, Gyms, Travel Agencies, and Corporates with visual page builder, inquiry CRM, and custom domain SSL.",
            sort_order: "1",
          },
        },
        {
          values: {
            icon_label: "02",
            category_tag: "₹499/mo E-Commerce",
            title: "Grocery, Pharmacy, Fashion & D2C Stores",
            description:
              "Complete online store with products, pack/size variants, cart & checkout drawer, customer OTP portal, coupons, tax rules, and warehouse stock.",
            sort_order: "2",
          },
        },
        {
          values: {
            icon_label: "03",
            category_tag: "Custom Plan",
            title: "Custom Next.js Web Apps & Bespoke Software",
            description:
              "Tailor-made portals, multi-vendor workflows, booking engines, B2B dashboards, and scalable MongoDB/Redis engineering scoped to your needs.",
            sort_order: "3",
          },
        },
        {
          values: {
            icon_label: "04",
            category_tag: "Mobile Apps",
            title: "Android Storefront & Service Mobile Apps",
            description:
              "Dedicated mobile app screens, REST v1 JSON APIs, Android release builds, and live mobile previews synced seamlessly with your website.",
            sort_order: "4",
          },
        },
        {
          values: {
            icon_label: "05",
            category_tag: "UI & Themes",
            title: "Industry-Specific Themes & Custom Fields",
            description:
              "Pre-designed storefronts for Kirana, Medical, Healthcare, Fitness, Ethnic Fashion, and Tours—plus custom fields and live HTML/CSS code editor.",
            sort_order: "5",
          },
        },
        {
          values: {
            icon_label: "06",
            category_tag: "Integrations",
            title: "Payments, OTP Auth, SMTP & Logistics",
            description:
              "Native integrations for Razorpay, Stripe, PhonePe, Paytm, PayPal, Shiprocket, custom SMTP email servers, WhatsApp, and Telegram alerts.",
            sort_order: "6",
          },
        },
      ],
    },
    {
      name: "Portfolio Showcase",
      slug: "kp-projects",
      icon: "briefcase",
      slugKey: "title",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Project Card",
            rows: [
              [
                [6, txt("f1", "Project Title", "title", { required: true, show_column: true, enable_search: true })],
                [3, txt("f2", "Category Label", "category", { required: true, show_column: true })],
                [3, txt("f3", "Filter Key (grocery/healthcare/e-commerce/fitness/travel)", "filter_tag", { required: true })],
              ],
              [
                [6, txt("f4", "Client / Plan Tag", "client_label", { show_column: true })],
                [6, txt("f5", "Tech / Capabilities", "tech_stack")],
              ],
              [[12, img("f6", "Preview Image", "image")]],
              [[12, area("f7", "Summary", "summary", { required: true })]],
              [[12, num("f8", "Sort Order", "sort_order", { default_value: "1", show_column: true })]],
            ],
          },
        ]),
      ],
      records: [
        {
          values: {
            title: "Hero Section — Fashion & Ethnic Store",
            category: "Fashion",
            filter_tag: "fashion e-commerce",
            client_label: "",
            image: "assets/images/showcase-1.webp",
            summary: "Editorial full-bleed hero showcase for fashion and apparel websites.",
            tech_stack: "",
            sort_order: "1",
          },
        },
        {
          values: {
            title: "Hero Section — Healthcare & Oral Care",
            category: "Healthcare",
            filter_tag: "healthcare e-commerce",
            client_label: "",
            image: "assets/images/showcase-2.webp",
            summary: "Conversion-focused healthcare and medical storefront hero layout.",
            tech_stack: "",
            sort_order: "2",
          },
        },
        {
          values: {
            title: "Hero Section — Interactive FMCG & Grocery",
            category: "FMCG & Retail",
            filter_tag: "fmcg e-commerce",
            client_label: "",
            image: "assets/images/showcase-3.webp",
            summary: "Bold 3D product carousel hero layout for retail and packaged goods.",
            tech_stack: "",
            sort_order: "3",
          },
        },
        {
          values: {
            title: "Hero Section — Destination Travel Slider",
            category: "Travel",
            filter_tag: "travel",
            client_label: "",
            image: "assets/images/showcase-4.webp",
            summary: "Scenic typography mountain hero layout for travel & holiday agencies.",
            tech_stack: "",
            sort_order: "4",
          },
        },
        {
          values: {
            title: "Hero Section — Global 3D Explorer",
            category: "Travel",
            filter_tag: "travel",
            client_label: "",
            image: "assets/images/showcase-5.webp",
            summary: "Interactive 3D globe and flight hero section for tour operators.",
            tech_stack: "",
            sort_order: "5",
          },
        },
        {
          values: {
            title: "Hero Section — Coastal Holidays Showcase",
            category: "Travel",
            filter_tag: "travel",
            client_label: "",
            image: "assets/images/showcase-6.webp",
            summary: "Atmospheric coastal travel hero layout with dual conversion CTAs.",
            tech_stack: "",
            sort_order: "6",
          },
        },
      ],
    },
    {
      name: "Platform Pillars",
      slug: "kp-capabilities",
      icon: "shield-check",
      slugKey: "title",
      layout: [
        col("c_main", 12, [
          {
            id: "s_main",
            title: "Capability Card",
            rows: [
              [
                [8, txt("f1", "Title", "title", { required: true, show_column: true })],
                [4, txt("f2", "Badge", "badge", { required: true, show_column: true })],
              ],
              [[12, area("f3", "Description", "description", { required: true })]],
              [[12, num("f4", "Sort Order", "sort_order", { default_value: "1", show_column: true })]],
            ],
          },
        ]),
      ],
      records: [
        {
          values: {
            badge: "Architecture",
            title: "100% Dynamic Data & Module Builder",
            description:
              "Every website receives isolated storage, custom field groups, visual page builder sections, and a full Theme Code Editor without touching core backend code.",
            sort_order: "1",
          },
        },
        {
          values: {
            badge: "Commerce & Security",
            title: "OTP Sign-In & Multi-Gateway Checkout",
            description:
              "Built-in 6-digit OTP verification for admins and shoppers alongside Razorpay, Stripe, PhonePe, Paytm, PayPal, and COD with prepaid support.",
            sort_order: "2",
          },
        },
        {
          values: {
            badge: "Performance",
            title: "WebP/AVIF Optimization & Redis Caching",
            description:
              "Automatic responsive image resizing, minified CSS/JS delivery, isolated tenant caching, and live traffic & analytics dashboards built right in.",
            sort_order: "3",
          },
        },
        {
          values: {
            badge: "Control",
            title: "Custom Domains, Color Palettes & SMTP",
            description:
              "Connect your own domain with DNS verification, pick personalized admin color themes, configure custom SMTP & email templates, and go live fast.",
            sort_order: "4",
          },
        },
      ],
    },
  ];

  await seedModulesFromSpecs(specs, resolveAsset);
}

export async function seedThemeResources(themeId: string): Promise<void> {
  const cleanId = String(themeId ?? "").trim();
  if (!cleanId) return;
  await connectDb();

  switch (cleanId) {
    case "aruvi-saree":
      await seedAruviSaree();
      break;
    case "lays-crunch-experience":
      await seedLaysCrunch();
      break;
    case "tour-travel-third":
      await seedWanderly();
      break;
    case "travel":
      await seedTravel();
      break;
    case "flyroots":
      await seedFlyrootsAll();
      break;
    case "magic-teeth-cleaner":
      await seedMagicTeethCleaner();
      break;
    case "kodetri-portfolio":
      await seedKodetriPortfolio();
      break;
    default:
      break;
  }

  const ver = themeSeedVersion(cleanId);
  await saveSetting(seededKey(cleanId), { v: ver, seededAt: new Date().toISOString() });
  await clearWebsiteCache();
}

const SUPPORTED_SEED_THEMES = new Set([
  "aruvi-saree",
  "lays-crunch-experience",
  "tour-travel-third",
  "travel",
  "flyroots",
  "magic-teeth-cleaner",
  "kodetri-portfolio",
]);

/**
 * Ensures the active website has its theme's starter DB schemas & records initialized once.
 * Subsequent renders hit `siteCached` in memory with zero DB queries, and deleting/editing items
 * in Admin is never overwritten because the `seeded-theme:<id>` Setting marker stays set.
 */
const gSeeds = globalThis as typeof globalThis & {
  __confirmedSeededThemes?: Set<string>;
};
const confirmedSeeded = (gSeeds.__confirmedSeededThemes ??= new Set<string>());

export async function ensureThemeSeeded(themeId: string): Promise<void> {
  const cleanId = String(themeId ?? "").trim();
  if (!SUPPORTED_SEED_THEMES.has(cleanId)) return;

  const siteId = getWebsiteContext()?.websiteId || "default";
  const ver = themeSeedVersion(cleanId);
  const lockKey = `${siteId}:${cleanId}:v${ver}`;
  if (confirmedSeeded.has(lockKey)) return;

  const isSeeded = await siteCached(`theme-seeded:${cleanId}:v${ver}`, async () => {
    await connectDb();
    const doc = await Setting.findOne({ key: seededKey(cleanId) }).select("value").lean();
    const v = (doc?.value as { v?: number } | undefined)?.v;
    return v === ver;
  });
  if (isSeeded) {
    confirmedSeeded.add(lockKey);
    return;
  }

  const running = inflightSeeds.get(lockKey);
  if (running) {
    await running;
    return;
  }

  const job = seedThemeResources(cleanId)
    .then(() => {
      confirmedSeeded.add(lockKey);
    })
    .finally(() => {
      inflightSeeds.delete(lockKey);
    });
  inflightSeeds.set(lockKey, job);
  await job;
}
