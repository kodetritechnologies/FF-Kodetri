import { emptyStyle, newId, type Block, type Column, type PropValue, type Section } from "./types";

/** A setting shown in the Properties panel. */
export interface FieldDef {
  name: string;
  label: string;
  type:
    | "text"
    | "textarea"
    | "number"
    | "range"
    | "select"
    | "color"
    | "checkbox"
    | "image"
    | "images"
    | "url"
    | "icon"
    | "align"
    | "slider"
    | "faq"
    | "form";
  options?: Array<{ value: string; label: string }>;
  min?: number;
  max?: number;
  step?: number;
  placeholder?: string;
  help?: string;
  /** Only shown when another prop has one of these values. */
  showIf?: { name: string; values: PropValue[] };
}

export interface BlockDef {
  type: string;
  label: string;
  /** Bootstrap Icons name. */
  icon: string;
  group: "Basic" | "Media" | "Content" | "Website";
  description: string;
  defaults: Record<string, PropValue>;
  fields: FieldDef[];
  /** Text props that are typed straight onto the canvas. */
  inline?: string[];
}

const ALIGN: FieldDef = { name: "align", label: "Alignment", type: "align" };
const BUTTON_STYLES = [
  { value: "primary", label: "Primary" },
  { value: "outline-primary", label: "Outline" },
  { value: "secondary", label: "Secondary" },
  { value: "success", label: "Green" },
  { value: "danger", label: "Red" },
  { value: "warning", label: "Yellow" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "link", label: "Text link" },
];
const SIZES = [
  { value: "sm", label: "Small" },
  { value: "md", label: "Medium" },
  { value: "lg", label: "Large" },
];

export const BLOCKS: BlockDef[] = [
  {
    type: "heading",
    label: "Heading",
    icon: "type-h1",
    group: "Basic",
    description: "A title for a section",
    defaults: { text: "Your heading here", level: "h2", align: "left", size: "", weight: "700" },
    inline: ["text"],
    fields: [
      { name: "text", label: "Text", type: "text" },
      {
        name: "level",
        label: "Tag",
        type: "select",
        options: ["h1", "h2", "h3", "h4", "h5", "h6"].map((v) => ({
          value: v,
          label: v.toUpperCase(),
        })),
      },
      {
        name: "size",
        label: "Font size (px)",
        type: "number",
        min: 0,
        max: 120,
        placeholder: "Automatic",
        help: "Leave empty for the tag's normal size.",
      },
      {
        name: "weight",
        label: "Weight",
        type: "select",
        options: ["300", "400", "500", "600", "700", "800"].map((v) => ({ value: v, label: v })),
      },
      ALIGN,
    ],
  },
  {
    type: "text",
    label: "Text",
    icon: "text-paragraph",
    group: "Basic",
    description: "Paragraphs, lists and links",
    defaults: {
      html: "<p>Start writing here. Click to edit this text.</p>",
      align: "left",
      size: "",
    },
    inline: ["html"],
    fields: [
      ALIGN,
      {
        name: "size",
        label: "Font size (px)",
        type: "number",
        min: 0,
        max: 60,
        placeholder: "Automatic",
      },
    ],
  },
  {
    type: "button",
    label: "Button",
    icon: "hand-index",
    group: "Basic",
    description: "A link that looks like a button",
    defaults: {
      text: "Click here",
      link: "#",
      variant: "primary",
      size: "md",
      align: "left",
      newTab: false,
      icon: "",
      fullWidth: false,
    },
    inline: ["text"],
    fields: [
      { name: "text", label: "Text", type: "text" },
      { name: "link", label: "Link", type: "url", placeholder: "/contact or https://…" },
      { name: "newTab", label: "Open in a new tab", type: "checkbox" },
      { name: "variant", label: "Style", type: "select", options: BUTTON_STYLES },
      { name: "size", label: "Size", type: "select", options: SIZES },
      { name: "icon", label: "Icon", type: "icon", help: "Bootstrap icon name, e.g. arrow-right" },
      { name: "fullWidth", label: "Full width", type: "checkbox" },
      ALIGN,
    ],
  },
  {
    type: "spacer",
    label: "Spacer",
    icon: "arrows-expand",
    group: "Basic",
    description: "Empty space",
    defaults: { height: 40 },
    fields: [{ name: "height", label: "Height (px)", type: "range", min: 5, max: 300, step: 5 }],
  },
  {
    type: "divider",
    label: "Divider",
    icon: "hr",
    group: "Basic",
    description: "A horizontal line",
    defaults: { color: "#dee2e6", thickness: 1, width: 100, lineStyle: "solid" },
    fields: [
      { name: "color", label: "Colour", type: "color" },
      { name: "thickness", label: "Thickness (px)", type: "range", min: 1, max: 10 },
      { name: "width", label: "Width (%)", type: "range", min: 10, max: 100, step: 5 },
      {
        name: "lineStyle",
        label: "Line",
        type: "select",
        options: ["solid", "dashed", "dotted"].map((v) => ({
          value: v,
          label: v[0].toUpperCase() + v.slice(1),
        })),
      },
    ],
  },
  {
    type: "image",
    label: "Image",
    icon: "image",
    group: "Media",
    description: "A picture from the media library",
    defaults: {
      src: "",
      alt: "",
      link: "",
      width: 100,
      align: "center",
      rounded: false,
      shadow: false,
      caption: "",
    },
    fields: [
      { name: "src", label: "Image", type: "image" },
      {
        name: "alt",
        label: "Alt text",
        type: "text",
        help: "Describes the image for screen readers and search engines.",
      },
      { name: "caption", label: "Caption", type: "text" },
      { name: "link", label: "Link", type: "url", placeholder: "Optional" },
      { name: "width", label: "Width (%)", type: "range", min: 10, max: 100, step: 5 },
      { name: "rounded", label: "Rounded corners", type: "checkbox" },
      { name: "shadow", label: "Shadow", type: "checkbox" },
      ALIGN,
    ],
  },
  {
    type: "gallery",
    label: "Gallery",
    icon: "images",
    group: "Media",
    description: "A grid of pictures",
    defaults: { images: [], columns: 3, gap: 1, ratio: "1/1" },
    fields: [
      { name: "images", label: "Images", type: "images" },
      { name: "columns", label: "Columns", type: "range", min: 1, max: 6 },
      { name: "gap", label: "Gap (rem)", type: "range", min: 0, max: 3, step: 0.25 },
      {
        name: "ratio",
        label: "Shape",
        type: "select",
        options: [
          { value: "1/1", label: "Square" },
          { value: "4/3", label: "Landscape 4:3" },
          { value: "16/9", label: "Wide 16:9" },
          { value: "3/4", label: "Portrait 3:4" },
        ],
      },
    ],
  },
  {
    type: "video",
    label: "Video",
    icon: "play-btn",
    group: "Media",
    description: "YouTube or Vimeo video",
    defaults: { url: "", ratio: "16x9" },
    fields: [
      {
        name: "url",
        label: "Video address",
        type: "url",
        placeholder: "https://www.youtube.com/watch?v=…",
        help: "YouTube and Vimeo links are supported.",
      },
      {
        name: "ratio",
        label: "Shape",
        type: "select",
        options: [
          { value: "16x9", label: "16:9" },
          { value: "4x3", label: "4:3" },
          { value: "1x1", label: "Square" },
        ],
      },
    ],
  },
  {
    type: "hero",
    label: "Hero banner",
    icon: "window-fullscreen",
    group: "Content",
    description: "Big title with a button",
    defaults: {
      title: "Build something great",
      subtitle: "A short line that explains what you offer.",
      buttonText: "Get started",
      buttonLink: "/contact",
      align: "center",
      dark: true,
    },
    inline: ["title", "subtitle"],
    fields: [
      { name: "title", label: "Title", type: "text" },
      { name: "subtitle", label: "Subtitle", type: "textarea" },
      {
        name: "buttonText",
        label: "Button text",
        type: "text",
        help: "Leave empty for no button.",
      },
      { name: "buttonLink", label: "Button link", type: "url" },
      { name: "dark", label: "Light text (for dark backgrounds)", type: "checkbox" },
      ALIGN,
    ],
  },
  {
    type: "iconbox",
    label: "Icon box",
    icon: "stars",
    group: "Content",
    description: "Icon, title and text",
    defaults: {
      icon: "lightning-charge",
      title: "Fast",
      text: "Explain this feature in a sentence or two.",
      align: "center",
      iconColor: "#1c4179",
      iconSize: 40,
    },
    inline: ["title", "text"],
    fields: [
      { name: "icon", label: "Icon", type: "icon" },
      { name: "iconColor", label: "Icon colour", type: "color" },
      { name: "iconSize", label: "Icon size (px)", type: "range", min: 16, max: 96, step: 2 },
      { name: "title", label: "Title", type: "text" },
      { name: "text", label: "Text", type: "textarea" },
      ALIGN,
    ],
  },
  {
    type: "card",
    label: "Card",
    icon: "card-heading",
    group: "Content",
    description: "Image, title, text and button in a box",
    defaults: {
      image: "",
      title: "Card title",
      text: "Some text about this card.",
      buttonText: "Learn more",
      buttonLink: "#",
    },
    inline: ["title", "text"],
    fields: [
      { name: "image", label: "Image", type: "image" },
      { name: "title", label: "Title", type: "text" },
      { name: "text", label: "Text", type: "textarea" },
      {
        name: "buttonText",
        label: "Button text",
        type: "text",
        help: "Leave empty for no button.",
      },
      { name: "buttonLink", label: "Button link", type: "url" },
    ],
  },
  {
    type: "testimonial",
    label: "Testimonial",
    icon: "chat-quote",
    group: "Content",
    description: "A quote from a customer",
    defaults: {
      quote: "Working with this team was a great experience.",
      name: "Customer name",
      role: "Company",
      photo: "",
      align: "center",
    },
    inline: ["quote", "name", "role"],
    fields: [
      { name: "quote", label: "Quote", type: "textarea" },
      { name: "name", label: "Name", type: "text" },
      { name: "role", label: "Role or company", type: "text" },
      { name: "photo", label: "Photo", type: "image" },
      ALIGN,
    ],
  },
  {
    type: "pricing",
    label: "Pricing",
    icon: "tag",
    group: "Content",
    description: "A plan with price and features",
    defaults: {
      plan: "Basic",
      price: "$19",
      period: "/month",
      features: "Feature one\nFeature two\nFeature three",
      buttonText: "Choose plan",
      buttonLink: "/contact",
      highlight: false,
    },
    inline: ["plan", "price"],
    fields: [
      { name: "plan", label: "Plan name", type: "text" },
      { name: "price", label: "Price", type: "text" },
      { name: "period", label: "Period", type: "text" },
      { name: "features", label: "Features (one per line)", type: "textarea" },
      { name: "buttonText", label: "Button text", type: "text" },
      { name: "buttonLink", label: "Button link", type: "url" },
      { name: "highlight", label: "Highlight this plan", type: "checkbox" },
    ],
  },
  {
    type: "counter",
    label: "Number",
    icon: "123",
    group: "Content",
    description: "A big number with a label",
    defaults: { value: "250+", label: "Happy clients", align: "center", color: "#1c4179" },
    inline: ["value", "label"],
    fields: [
      { name: "value", label: "Number", type: "text" },
      { name: "label", label: "Label", type: "text" },
      { name: "color", label: "Number colour", type: "color" },
      ALIGN,
    ],
  },
  {
    type: "list",
    label: "Check list",
    icon: "list-check",
    group: "Content",
    description: "Points with tick icons",
    defaults: {
      items: "First point\nSecond point\nThird point",
      icon: "check-circle-fill",
      iconColor: "#198754",
    },
    fields: [
      { name: "items", label: "Points (one per line)", type: "textarea" },
      { name: "icon", label: "Icon", type: "icon" },
      { name: "iconColor", label: "Icon colour", type: "color" },
    ],
  },
  {
    type: "accordion",
    label: "Accordion",
    icon: "menu-button-wide",
    group: "Content",
    description: "Questions that open on click",
    defaults: {
      items:
        "First question?|The answer to the first question.\nSecond question?|The answer to the second question.",
    },
    fields: [
      { name: "items", label: "Items", type: "textarea", help: "One per line: question|answer" },
    ],
  },
  {
    type: "html",
    label: "HTML",
    icon: "code-slash",
    group: "Content",
    description: "Your own HTML (scripts are removed)",
    defaults: { code: "<p>Custom HTML</p>" },
    fields: [
      {
        name: "code",
        label: "HTML",
        type: "textarea",
        help: "Scripts, styles and event attributes are removed when the page is saved.",
      },
    ],
  },
  {
    type: "slider",
    label: "Slider",
    icon: "collection-play",
    group: "Website",
    description: "A slider made under CMS → Slider",
    defaults: { slug: "" },
    fields: [{ name: "slug", label: "Slider", type: "slider" }],
  },
  {
    type: "faq",
    label: "FAQ",
    icon: "patch-question",
    group: "Website",
    description: "An FAQ made under CMS → FAQ",
    defaults: { slug: "", showTitle: true },
    fields: [
      { name: "slug", label: "FAQ", type: "faq" },
      { name: "showTitle", label: "Show its title", type: "checkbox" },
    ],
  },
  {
    type: "form",
    label: "Form",
    icon: "ui-checks",
    group: "Website",
    description: "A form made in the Form Builder",
    defaults: { slug: "" },
    fields: [{ name: "slug", label: "Form", type: "form" }],
  },
  {
    type: "contact",
    label: "Contact form",
    icon: "envelope-paper",
    group: "Website",
    description: "Messages arrive under Inquiry",
    defaults: { type: "General" },
    fields: [
      {
        name: "type",
        label: "Inquiry type",
        type: "text",
        help: "Shown as the type of each message in Inquiry.",
      },
    ],
  },
  {
    type: "blogs",
    label: "Latest blogs",
    icon: "journal-richtext",
    group: "Website",
    description: "Newest published blog posts",
    defaults: { count: 3, showButton: true },
    fields: [
      { name: "count", label: "Number of posts", type: "range", min: 1, max: 12 },
      { name: "showButton", label: 'Show "View all posts"', type: "checkbox" },
    ],
  },
  {
    type: "products",
    label: "Products",
    icon: "bag",
    group: "Website",
    description: "Product cards from the store (store websites)",
    defaults: { count: 4, columns: "4", category: "", flag: "", sort: "newest", onSale: false, showButton: true },
    fields: [
      { name: "count", label: "Number of products", type: "range", min: 1, max: 24 },
      { name: "columns", label: "Cards per row", type: "select", options: ["2", "3", "4"].map((value) => ({ value, label: value })) },
      { name: "category", label: "Category slug", type: "text", help: "Empty: all categories. Several: mugs,cups" },
      {
        name: "flag",
        label: "Only",
        type: "select",
        options: [
          { value: "", label: "All products" },
          { value: "featured", label: "Featured" },
          { value: "hot", label: "Hot" },
          { value: "trending", label: "Trending" },
          { value: "recommended", label: "Recommended" },
        ],
      },
      {
        name: "sort",
        label: "Order",
        type: "select",
        options: [
          { value: "newest", label: "Newest first" },
          { value: "price_asc", label: "Price: low to high" },
          { value: "price_desc", label: "Price: high to low" },
          { value: "name", label: "Name" },
          { value: "random", label: "Random" },
        ],
      },
      { name: "onSale", label: "Only products on sale", type: "checkbox" },
      { name: "showButton", label: 'Show "View all products"', type: "checkbox" },
    ],
  },
];

export function blockDef(type: string): BlockDef | undefined {
  return BLOCKS.find((block) => block.type === type);
}

export function createBlock(
  type: string,
  props: Record<string, PropValue> = {},
  style = emptyStyle({ marginBottom: 1 }),
): Block {
  const def = blockDef(type);
  return { id: newId(), type, props: { ...(def?.defaults ?? {}), ...props }, style };
}

/** Columns that split the row evenly on desktop and stack on phones. */
export function createColumns(count: number): Column[] {
  const desktop = Math.max(1, Math.floor(12 / count));
  const tablet = count >= 3 ? 6 : desktop;
  return Array.from({ length: count }, () => ({
    id: newId(),
    width: { desktop, tablet, mobile: 12 },
    align: "start" as const,
    style: emptyStyle(),
    blocks: [],
  }));
}

export function createSection(
  columns: number | Column[] = 1,
  overrides: Partial<Section> = {},
): Section {
  return {
    id: newId(),
    layout: "boxed",
    backgroundImage: "",
    overlay: 0,
    gap: 1.5,
    verticalAlign: "start",
    minHeight: 0,
    style: emptyStyle({ paddingY: 3 }),
    columns: typeof columns === "number" ? createColumns(columns) : columns,
    ...overrides,
  };
}

/** A section from the active theme with the theme's own starting values. */
export function createThemeSection(type: string, props: Record<string, PropValue>): Section {
  return createSection([], { layout: "full", gap: 0, style: emptyStyle(), theme: { type, props } });
}

/** Column layouts offered when adding a section: widths in twelfths. */
export const LAYOUTS: Array<{ label: string; widths: number[] }> = [
  { label: "1 column", widths: [12] },
  { label: "2 columns", widths: [6, 6] },
  { label: "3 columns", widths: [4, 4, 4] },
  { label: "4 columns", widths: [3, 3, 3, 3] },
  { label: "Wide left", widths: [8, 4] },
  { label: "Wide right", widths: [4, 8] },
  { label: "Side + main", widths: [3, 9] },
];

export function sectionWithWidths(widths: number[]): Section {
  return createSection(
    widths.map((width) => ({
      id: newId(),
      width: { desktop: width, tablet: widths.length >= 3 ? 6 : width, mobile: 12 },
      align: "start" as const,
      style: emptyStyle(),
      blocks: [],
    })),
  );
}

/** Ready-made sections. Each call returns fresh ids. */
export const TEMPLATES: Array<{ name: string; icon: string; make: () => Section }> = [
  {
    name: "Hero",
    icon: "window-fullscreen",
    make: () => {
      const section = createSection(1, {
        minHeight: 420,
        verticalAlign: "center",
        style: emptyStyle({ paddingY: 5, background: "#0b1f3f", color: "#ffffff" }),
      });
      section.columns[0].blocks.push(createBlock("hero", {}, emptyStyle()));
      return section;
    },
  },
  {
    name: "Features",
    icon: "grid-3x3-gap",
    make: () => {
      const section = createSection(3, { style: emptyStyle({ paddingY: 4 }) });
      const items = [
        ["lightning-charge", "Fast", "Pages load quickly on every device."],
        ["shield-check", "Secure", "Your data is protected at every step."],
        ["headset", "Support", "Real people ready to help you."],
      ];
      section.columns.forEach((column, index) =>
        column.blocks.push(
          createBlock("iconbox", {
            icon: items[index][0],
            title: items[index][1],
            text: items[index][2],
          }),
        ),
      );
      return section;
    },
  },
  {
    name: "Text + image",
    icon: "layout-split",
    make: () => {
      const section = sectionWithWidths([6, 6]);
      section.verticalAlign = "center";
      section.columns[0].blocks.push(
        createBlock("heading", { text: "About us" }),
        createBlock("text", {
          html: "<p>Tell visitors who you are and what makes you different.</p>",
        }),
        createBlock("button", { text: "Read more", link: "/about" }),
      );
      section.columns[1].blocks.push(createBlock("image", { rounded: true }));
      return section;
    },
  },
  {
    name: "Call to action",
    icon: "megaphone",
    make: () => {
      const section = createSection(1, {
        style: emptyStyle({ paddingY: 4, background: "#e6ecf7" }),
      });
      section.columns[0].blocks.push(
        createBlock("heading", { text: "Ready to get started?", align: "center" }),
        createBlock("text", {
          html: "<p>Talk to us today and get a free quote.</p>",
          align: "center",
        }),
        createBlock("button", {
          text: "Contact us",
          link: "/contact",
          align: "center",
          size: "lg",
        }),
      );
      return section;
    },
  },
  {
    name: "Testimonials",
    icon: "chat-quote",
    make: () => {
      const section = createSection(3, { style: emptyStyle({ paddingY: 4 }) });
      section.columns.forEach((column) => column.blocks.push(createBlock("testimonial")));
      return section;
    },
  },
  {
    name: "Pricing",
    icon: "tags",
    make: () => {
      const section = createSection(3, { style: emptyStyle({ paddingY: 4 }) });
      const plans: Array<[string, string, boolean]> = [
        ["Basic", "$19", false],
        ["Pro", "$49", true],
        ["Business", "$99", false],
      ];
      section.columns.forEach((column, index) =>
        column.blocks.push(
          createBlock("pricing", {
            plan: plans[index][0],
            price: plans[index][1],
            highlight: plans[index][2],
          }),
        ),
      );
      return section;
    },
  },
  {
    name: "Numbers",
    icon: "bar-chart",
    make: () => {
      const section = createSection(4, { style: emptyStyle({ paddingY: 3 }) });
      const numbers = [
        ["250+", "Happy clients"],
        ["12", "Years"],
        ["40", "Team members"],
        ["99%", "Satisfaction"],
      ];
      section.columns.forEach((column, index) => {
        column.width = { desktop: 3, tablet: 6, mobile: 6 };
        column.blocks.push(
          createBlock("counter", { value: numbers[index][0], label: numbers[index][1] }),
        );
      });
      return section;
    },
  },
  {
    name: "Contact",
    icon: "envelope-paper",
    make: () => {
      const section = sectionWithWidths([5, 7]);
      section.columns[0].blocks.push(
        createBlock("heading", { text: "Get in touch" }),
        createBlock("text", {
          html: "<p>Send us a message and we will reply within one working day.</p>",
        }),
        createBlock("list", {
          items: "Email us any time\nCall during office hours\nVisit our office",
          icon: "check2",
        }),
      );
      section.columns[1].blocks.push(createBlock("contact"));
      return section;
    },
  },
];
