/** The shortcodes page and blog content understand (rendered by components/site/content.tsx). */
export interface ShortcodeParam {
  name: string;
  type: "text" | "number";
  required: boolean;
  default: string;
  description: string;
}

export interface ShortcodeDef {
  name: string;
  title: string;
  description: string;
  params: ShortcodeParam[];
  example: string;
  /** Which list of real items fills the "Ready to copy" box. */
  source?: "sliders" | "faqs" | "forms" | "modules" | "customFields";
}

export const SHORTCODES: ShortcodeDef[] = [
  {
    name: "slider",
    title: "Slider",
    description: "Shows a slider from CMS → Slider, with its slides, headings and links.",
    params: [{ name: "slug", type: "text", required: true, default: "", description: "The slider's slug." }],
    example: '[slider slug="home-banner"]',
    source: "sliders",
  },
  {
    name: "faq",
    title: "FAQ",
    description: "Shows the questions and answers of an FAQ from CMS → FAQ, as an accordion.",
    params: [{ name: "slug", type: "text", required: true, default: "", description: "The FAQ's slug." }],
    example: '[faq slug="general-questions"]',
    source: "faqs",
  },
  {
    name: "forms",
    title: "Form Builder form",
    description: "Shows a form made in Builders → Form Builder. Answers are saved under its submissions and emailed as the form says. [form slug=\"..\"] works too.",
    params: [{ name: "slug", type: "text", required: true, default: "", description: "The form's slug." }],
    example: '[forms slug="admission-enquiry"]',
    source: "forms",
  },
  {
    name: "contact-form",
    title: "Contact form",
    description: "The built-in contact form. Messages arrive under CMS → Inquiry.",
    params: [{ name: "type", type: "text", required: false, default: "General", description: "The inquiry type saved with each message, e.g. Sales or Support." }],
    example: '[contact-form type="Sales"]',
  },
  {
    name: "latest-blogs",
    title: "Latest blog posts",
    description: "Cards of the newest published posts, with a \"View all posts\" button.",
    params: [{ name: "count", type: "number", required: false, default: "3", description: "How many posts (1–12)." }],
    example: '[latest-blogs count="6"]',
  },
  {
    name: "product-grid",
    title: "Product grid",
    description: "Cards of store products (store websites only), with a \"View all products\" button.",
    params: [
      { name: "limit", type: "number", required: false, default: "4", description: "How many products (1–24)." },
      { name: "columns", type: "number", required: false, default: "4", description: "Cards per row (2–4)." },
      { name: "category", type: "text", required: false, default: "", description: "Category slug(s), e.g. mugs or mugs,cups. Sub-categories are included." },
      { name: "featured", type: "text", required: false, default: "false", description: "true: only Featured products." },
      { name: "flag", type: "text", required: false, default: "", description: "hot, trending or recommended: only those products." },
      { name: "sort", type: "text", required: false, default: "newest", description: "newest, price_asc, price_desc, name or random." },
      { name: "on-sale", type: "text", required: false, default: "false", description: "true: only products on sale." },
      { name: "title", type: "text", required: false, default: "", description: "A heading above the cards." },
      { name: "button", type: "text", required: false, default: "true", description: "false hides the \"View all products\" button." },
    ],
    example: '[product-grid limit="8" category="mugs" featured="true" columns="4"]',
  },
  {
    name: "module",
    title: "Module records",
    description: "Cards of the latest active records of a Module Builder module that has \"Show on Website\" on.",
    params: [
      { name: "slug", type: "text", required: true, default: "", description: "The module's slug." },
      { name: "limit", type: "number", required: false, default: "6", description: "How many records (1–24)." },
      { name: "columns", type: "number", required: false, default: "3", description: "Cards per row (1–4)." },
    ],
    example: '[module slug="projects" limit="6" columns="3"]',
    source: "modules",
  },
  {
    name: "custom-field",
    title: "Custom Field value",
    description: "The value of one of the page's or post's Custom Fields: text, number, image, file link or gallery.",
    params: [{ name: "name", type: "text", required: true, default: "", description: "The field name (ID) from Builders → Custom Field." }],
    example: '[custom-field name="hero_subtitle"]',
    source: "customFields",
  },
];
