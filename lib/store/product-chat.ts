import "server-only";
import { AiError, aiComplete, readJson } from "@/lib/ai";
import { connectDb } from "@/lib/db";
import { plainText } from "@/lib/security/sanitize";
import { getSite } from "@/lib/site";
import { Brand } from "@/models/Brand";
import { Category } from "@/models/Category";
import { Product, PRODUCT_STATUSES } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Tag } from "@/models/Tag";
import { saveProduct, type ProductInput } from "./products";

/**
 * Products → AI Chat. The AI answers with one JSON object per step and may call tools:
 * read tools (search, show, categories, brands) run at once; write tools (create, update) only
 * prepare a proposal that the admin applies with a button, through the normal product save.
 */
export interface ChatMessage {
  role: "admin" | "assistant";
  text: string;
}
export interface ChatProductRow {
  id: string;
  name: string;
  sku: string;
  status: string;
  price: number | null;
  salePrice: number | null;
  stock: number | null;
  type: string;
}
export interface ChatProposal {
  kind: "create" | "update";
  /** The product to change (update only). */
  id: string;
  name: string;
  changes: ProposalChanges;
  /** "Price: 500 → 450" lines for the confirmation card. */
  lines: string[];
}
export interface ProposalChanges {
  name?: string;
  status?: string;
  price?: number;
  sale_price?: number | null;
  sku?: string;
  stock?: number | null;
  short_description?: string;
  description?: string;
  meta_title?: string;
  meta_description?: string;
  featured?: boolean;
  category?: string;
  brand?: string;
}
export interface ChatAnswer {
  ok: boolean;
  message?: string;
  reply: string;
  products: ChatProductRow[];
  proposal: ChatProposal | null;
  /** What the assistant looked at, e.g. "Searched products: mug". */
  steps: string[];
}

const MAX_STEPS = 4;
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const STATUSES = PRODUCT_STATUSES as readonly string[];
const clip = (value: unknown, max: number) => plainText(String(value ?? "")).replace(/\s+/g, " ").trim().slice(0, max);
const isId = (value: unknown) => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);
const num = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(String(value).replace(/[,\s₹$€£]/g, ""));
  return Number.isFinite(n) ? n : NaN;
};

const SYSTEM = `You are the product assistant inside an online store's admin panel. You help the admin find, check, create and update products.
Answer ONLY with one JSON object, no other text:
{"reply": "what you say to the admin (plain text, short)", "tool": "tool name or empty", "args": {}}
Tools:
- search_products {"query": "words, name or SKU (may be empty)", "status": "draft|published|coming_soon|archived (optional)", "stock": "out|low (optional)", "limit": 1-20}
- get_product {"id": "product id from a search"}
- list_categories {}
- list_brands {}
- create_product {"name", "price", "sale_price", "sku", "stock", "status": "draft|published", "short_description", "description", "category", "brand", "meta_title", "meta_description"} (a simple product; only name and price are required; category and brand by their exact existing names)
- update_product {"id": "product id", "changes": {"name", "status", "price", "sale_price", "short_description", "description", "meta_title", "meta_description", "featured": true|false, "category", "brand"}} (only the fields to change)
Rules:
- Use a read tool when you need facts; you then get its result and answer again. Never invent products, ids, prices or stock.
- create_product and update_product are NOT saved by you: the admin sees the change and presses Apply. Say so in "reply".
- Use ids only from tool results. To change a product you have not looked up, search for it first.
- Prices are numbers without currency signs. Descriptions are plain text or simple HTML (<p>, <ul><li>, <strong>).
- When no tool is needed, set "tool" to "".`;

type Tool = "search_products" | "get_product" | "list_categories" | "list_brands" | "create_product" | "update_product";

async function rowsFor(products: Array<{ _id: unknown; name: string; status: string; type: string }>): Promise<ChatProductRow[]> {
  const variants = await ProductVariant.find({ product: { $in: products.map((row) => String(row._id)) } })
    .select("product sku price sale_price track_stock stock")
    .lean();
  return products.map((product) => {
    const own = variants.filter((row) => String(row.product) === String(product._id));
    const first = own[0];
    const tracked = own.filter((row) => row.track_stock);
    return {
      id: String(product._id),
      name: product.name,
      sku: own.map((row) => row.sku).filter(Boolean).join(", "),
      status: product.status,
      price: first ? first.price : null,
      salePrice: first && first.sale_price !== null && first.sale_price !== undefined ? Number(first.sale_price) : null,
      stock: tracked.length ? tracked.reduce((sum, row) => sum + (row.stock ?? 0), 0) : null,
      type: product.type,
    };
  });
}

async function searchProducts(args: Record<string, unknown>): Promise<ChatProductRow[]> {
  const query = clip(args.query, 100);
  const limit = Math.min(20, Math.max(1, Math.trunc(Number(args.limit) || 10)));
  const filter: Record<string, unknown> = { deleted_at: null };
  if (STATUSES.includes(String(args.status))) filter.status = String(args.status);
  if (query) {
    const pattern = new RegExp(escapeRegex(query), "i");
    const bySku = await ProductVariant.find({ sku: pattern }).select("product").limit(50).lean();
    filter.$or = [{ name: pattern }, { slug: pattern }, { _id: { $in: bySku.map((row) => row.product) } }];
  }
  if (args.stock === "out" || args.stock === "low") {
    const low = await ProductVariant.find({ track_stock: true, stock: args.stock === "out" ? { $lte: 0 } : { $lte: 5 } }).select("product").limit(500).lean();
    filter._id = { $in: low.map((row) => row.product) };
  }
  const products = await Product.find(filter).sort({ updated_at: -1 }).limit(limit).select("name status type").lean();
  return rowsFor(products);
}

async function getProduct(args: Record<string, unknown>) {
  if (!isId(args.id)) return { error: "Give the product id from a search." };
  const product = await Product.findOne({ _id: args.id, deleted_at: null }).lean();
  if (!product) return { error: "No product with this id." };
  const [variants, categories, brand, tags] = await Promise.all([
    ProductVariant.find({ product: product._id }).select("name sku price sale_price track_stock stock").lean(),
    Category.find({ _id: { $in: product.categories ?? [] } }).select("name").lean(),
    product.brand ? Brand.findById(product.brand).select("name").lean() : null,
    Tag.find({ _id: { $in: product.tags ?? [] } }).select("name").lean(),
  ]);
  return {
    id: String(product._id),
    name: product.name,
    slug: product.slug,
    type: product.type,
    status: product.status,
    short_description: clip(product.short_description, 600),
    description: clip(String(product.description ?? "").replace(/<[^>]*>/g, " "), 1500),
    categories: categories.map((row) => row.name),
    brand: brand?.name ?? "",
    tags: tags.map((row) => row.name),
    featured: product.featured === true,
    meta_title: product.meta_title ?? "",
    meta_description: product.meta_description ?? "",
    variants: variants.map((row) => ({ name: row.name || "(single)", sku: row.sku, price: row.price, sale_price: row.sale_price ?? null, stock: row.track_stock ? (row.stock ?? 0) : "unlimited" })),
  };
}

/** Checks a create / update request of the AI and turns it into a proposal (nothing is saved). */
async function prepare(tool: "create_product" | "update_product", args: Record<string, unknown>): Promise<ChatProposal | string> {
  const raw = (tool === "update_product" ? args.changes : args) as Record<string, unknown> | undefined;
  if (!raw || typeof raw !== "object") return "No changes were given.";
  const changes: ProposalChanges = {};
  const lines: string[] = [];
  let current: Awaited<ReturnType<typeof getProduct>> | null = null;
  if (tool === "update_product") {
    current = await getProduct(args);
    if ("error" in current) return String(current.error);
  }
  const old = current && !("error" in current) ? current : null;
  const simple = !old || old.type === "simple";
  const text = (key: "name" | "short_description" | "description" | "meta_title" | "meta_description", max: number, label: string) => {
    if (raw[key] === undefined) return;
    const value = String(raw[key] ?? "").trim().slice(0, max);
    if (!value && key === "name") return;
    // Unchanged values are left out (the descriptions are compared as text).
    const plainNew = clip(String(value).replace(/<[^>]*>/g, " "), max);
    // get_product shows at most 1500 characters of the description, so only shorter ones are compared.
    if (old && plainNew.length < 1400 && plainNew === clip(String(old[key] ?? "").replace(/<[^>]*>/g, " "), max)) return;
    changes[key] = value;
    const shown = clip(value.replace(/<[^>]*>/g, " "), 80);
    lines.push(old ? `${label}: ${clip(String(old[key] ?? ""), 60) || "(empty)"} → ${shown || "(empty)"}` : `${label}: ${shown}`);
  };
  text("name", 200, "Name");
  text("short_description", 2000, "Short description");
  text("description", 20000, "Description");
  text("meta_title", 200, "Meta title");
  text("meta_description", 300, "Meta description");
  if (raw.status !== undefined) {
    const status = String(raw.status);
    if (!STATUSES.includes(status) || status === "coming_soon") return `Unknown status "${clip(status, 30)}". Use draft, published or archived.`;
    if (old?.status !== status) {
      changes.status = status;
      lines.push(old ? `Status: ${old.status} → ${status}` : `Status: ${status}`);
    }
  }
  for (const key of ["price", "sale_price"] as const) {
    if (raw[key] === undefined) continue;
    if (!simple) return "Prices of a product with variants are changed on its edit page (one price per variant).";
    const value = num(raw[key]);
    if (value === null && key === "sale_price") {
      changes.sale_price = null;
      lines.push("Sale price: removed");
      continue;
    }
    if (value === null || Number.isNaN(value) || value < 0 || value > 100_000_000) return `${key === "price" ? "Price" : "Sale price"} must be a number of 0 or more.`;
    changes[key] = Math.round(value * 100) / 100;
    const before = old ? (key === "price" ? old.variants[0]?.price : old.variants[0]?.sale_price) : null;
    if (old && before !== null && before !== undefined && Number(before) === changes[key]) {
      delete changes[key];
      continue;
    }
    lines.push(`${key === "price" ? "Price" : "Sale price"}: ${old ? `${before ?? "(none)"} → ` : ""}${changes[key]}`);
  }
  const price = changes.price ?? (old ? Number(old.variants[0]?.price) : null);
  if (changes.sale_price !== undefined && changes.sale_price !== null && price !== null && changes.sale_price >= price) return "The sale price must be lower than the price.";
  if (!old) {
    if (!changes.name) return "A new product needs a name.";
    if (changes.price === undefined) return "A new product needs a price.";
    if (raw.sku !== undefined) {
      const sku = clip(raw.sku, 64);
      if (sku && (await ProductVariant.exists({ sku: new RegExp(`^${escapeRegex(sku)}$`, "i") }))) return `The SKU ${sku} is used by another product.`;
      if (sku) {
        changes.sku = sku;
        lines.push(`SKU: ${sku}`);
      }
    }
    if (raw.stock !== undefined && raw.stock !== null && raw.stock !== "") {
      const stock = num(raw.stock);
      if (stock === null || Number.isNaN(stock) || stock < 0 || !Number.isInteger(stock)) return "Stock must be a whole number of 0 or more.";
      changes.stock = stock;
      lines.push(`Starting stock: ${stock}`);
    }
  }
  if (raw.featured !== undefined) {
    changes.featured = raw.featured === true || raw.featured === "true";
    lines.push(`Featured: ${changes.featured ? "yes" : "no"}`);
  }
  if (raw.category !== undefined && clip(raw.category, 150)) {
    const found = await Category.findOne({ type: "product", name: new RegExp(`^${escapeRegex(clip(raw.category, 150))}$`, "i") }).select("name").lean();
    if (!found) return `There is no product category named "${clip(raw.category, 60)}". Use list_categories.`;
    changes.category = String(found._id);
    lines.push(`Category: ${found.name}`);
  }
  if (raw.brand !== undefined && clip(raw.brand, 100)) {
    const found = await Brand.findOne({ name: new RegExp(`^${escapeRegex(clip(raw.brand, 100))}$`, "i") }).select("name").lean();
    if (!found) return `There is no brand named "${clip(raw.brand, 60)}". Use list_brands.`;
    changes.brand = String(found._id);
    lines.push(`Brand: ${found.name}`);
  }
  if (!lines.length) return "Nothing would change.";
  return { kind: old ? "update" : "create", id: old ? old.id : "", name: changes.name ?? old?.name ?? "", changes, lines };
}

/** One admin message → the assistant's answer, after up to four tool steps. */
export async function productChat(history: ChatMessage[], adminId: string): Promise<ChatAnswer> {
  const messages = history
    .filter((item) => (item.role === "admin" || item.role === "assistant") && typeof item.text === "string" && item.text.trim())
    .slice(-12)
    .map((item) => `${item.role === "admin" ? "Admin" : "Assistant"}: ${item.text.trim().slice(0, 2000)}`);
  if (!messages.length || !messages.at(-1)!.startsWith("Admin:")) return { ok: false, message: "Write a message first.", reply: "", products: [], proposal: null, steps: [] };
  await connectDb();
  const site = await getSite().catch(() => null);
  const currency = site?.currency?.code ?? "";
  const notes: string[] = [];
  const steps: string[] = [];
  let products: ChatProductRow[] = [];
  let reply = "";
  for (let step = 0; step < MAX_STEPS; step++) {
    const prompt = [`Store currency: ${currency || "not set"}.`, "Conversation:", ...messages, ...(notes.length ? ["Tool results so far:", ...notes] : []), "Your JSON answer:"].join("\n");
    let answer: { reply?: unknown; tool?: unknown; args?: unknown };
    try {
      answer = readJson(await aiComplete({ system: SYSTEM, prompt, maxTokens: 1500, adminId }));
    } catch (error) {
      if (error instanceof AiError) return { ok: false, message: error.message, reply: "", products, proposal: null, steps };
      return { ok: false, message: "The AI answer could not be read. Please try again.", reply: "", products, proposal: null, steps };
    }
    reply = clip(answer?.reply, 2000);
    const tool = String(answer?.tool ?? "") as Tool | "";
    const args = answer?.args && typeof answer.args === "object" && !Array.isArray(answer.args) ? (answer.args as Record<string, unknown>) : {};
    if (!tool) return { ok: true, reply: reply || "Done.", products, proposal: null, steps };
    if (tool === "search_products") {
      products = await searchProducts(args);
      steps.push(`Searched products${clip(args.query, 40) ? `: ${clip(args.query, 40)}` : ""}${STATUSES.includes(String(args.status)) ? ` (${args.status})` : ""}${args.stock === "out" || args.stock === "low" ? ` (${args.stock} of stock)` : ""}`);
      notes.push(`search_products returned ${products.length} products: ${JSON.stringify(products)}`);
    } else if (tool === "get_product") {
      const found = await getProduct(args);
      steps.push("error" in found ? "Looked for a product (not found)" : `Opened ${found.name}`);
      notes.push(`get_product returned: ${JSON.stringify(found)}`);
    } else if (tool === "list_categories") {
      const rows = await Category.find({ type: "product" }).sort({ name: 1 }).limit(200).select("name").lean();
      steps.push("Listed categories");
      notes.push(`list_categories returned: ${JSON.stringify(rows.map((row) => row.name))}`);
    } else if (tool === "list_brands") {
      const rows = await Brand.find().sort({ name: 1 }).limit(200).select("name").lean();
      steps.push("Listed brands");
      notes.push(`list_brands returned: ${JSON.stringify(rows.map((row) => row.name))}`);
    } else if (tool === "create_product" || tool === "update_product") {
      const proposal = await prepare(tool, args);
      if (typeof proposal === "string") {
        steps.push(`Change refused: ${proposal}`);
        notes.push(`${tool} was refused: ${proposal} Tell the admin or fix it.`);
        continue;
      }
      return { ok: true, reply: reply || "Here is the change. Press Apply to save it.", products, proposal, steps };
    } else notes.push(`There is no tool "${clip(tool, 40)}".`);
  }
  return { ok: true, reply: reply || "I could not finish this. Please ask in another way.", products, proposal: null, steps };
}

function localInput(date: Date | null | undefined, timeZone: string): string {
  if (!date) return "";
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date).map((part) => [part.type, part.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}
const toHtml = (value: string) => (/<[a-z][\s\S]*>/i.test(value) ? value : value.split(/\n{2,}/).map((part) => `<p>${part.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>")}</p>`).join(""));

/** "Apply": saves a proposal through the normal product save (checked again there). */
export async function applyProposal(proposal: ChatProposal, actor: { name: string }): Promise<{ ok: boolean; message: string; id?: string }> {
  await connectDb();
  const timeZone = (await getSite())?.timezone ?? "UTC";
  // The proposal comes back from the browser: check it again as if the AI had just sent it.
  const checked = await prepare(proposal.kind === "update" ? "update_product" : "create_product", proposal.kind === "update" ? { id: proposal.id, changes: { ...proposal.changes, category: undefined, brand: undefined } } : { ...proposal.changes, category: undefined, brand: undefined });
  if (typeof checked === "string") return { ok: false, message: checked };
  const changes = proposal.changes;
  const categoryId = isId(changes.category) && (await Category.exists({ _id: changes.category, type: "product" })) ? String(changes.category) : "";
  const brandId = isId(changes.brand) && (await Brand.exists({ _id: changes.brand })) ? String(changes.brand) : "";
  let input: ProductInput;
  if (proposal.kind === "create") {
    const description = changes.description ? toHtml(changes.description) : "";
    const short = changes.short_description ? toHtml(changes.short_description) : description ? `<p>${clip(description.replace(/<[^>]*>/g, " "), 200)}</p>` : `<p>${clip(changes.name, 200)}</p>`;
    input = {
      id: "",
      name: String(changes.name ?? ""),
      slug: "",
      type: "simple",
      short_description: short,
      description,
      status: changes.status === "published" ? "published" : changes.status === "archived" ? "archived" : "draft",
      published_at: "",
      categories: categoryId ? [categoryId] : [],
      tags: [],
      brand: brandId,
      featured_image: "",
      gallery: [],
      attributes: [],
      variants: [{ name: "", options: {}, sku: changes.sku ?? "", barcode: "", price: changes.price ?? "", sale_price: changes.sale_price ?? "", track: changes.stock !== undefined && changes.stock !== null, quantity: changes.stock ?? "", weight: "", length: "", width: "", height: "", image: "" }],
      taxable: true,
      tax_rate: "",
      featured: changes.featured === true,
      hot: false,
      trending: false,
      recommended: false,
      related_products: [],
      requires_shipping: true,
      is_digital: false,
      digital_file: "",
      download_limit: "",
      download_days: "",
      meta_title: changes.meta_title ?? "",
      meta_keywords: "",
      meta_description: changes.meta_description ?? "",
      advanced: { focus_keyword: "", robots_meta: "index, follow", canonical_url: "", schema_markup: "" },
      warehouse: "",
    };
  } else {
    const product = await Product.findOne({ _id: proposal.id, deleted_at: null }).lean();
    if (!product) return { ok: false, message: "This product no longer exists." };
    const variants = await ProductVariant.find({ product: product._id }).sort({ position: 1, _id: 1 }).lean();
    const text = (value: unknown) => (value === null || value === undefined ? "" : String(value));
    input = {
      id: String(product._id),
      name: changes.name ?? product.name,
      slug: product.slug,
      type: product.type,
      short_description: changes.short_description !== undefined ? toHtml(changes.short_description) : (product.short_description ?? ""),
      description: changes.description !== undefined ? toHtml(changes.description) : (product.description ?? ""),
      status: changes.status ?? product.status,
      published_at: localInput(product.published_at, timeZone),
      categories: categoryId ? [...new Set([...(product.categories ?? []).map(String), categoryId])] : (product.categories ?? []).map(String),
      tags: (product.tags ?? []).map(String),
      brand: brandId || (product.brand ? String(product.brand) : ""),
      featured_image: product.featured_image ? String(product.featured_image) : "",
      gallery: (product.gallery ?? []).map(String),
      attributes: (product.attributes ?? []).map((row) => ({ name: row.name ?? "", values: [...row.values] })),
      variants: variants.map((variant, index) => ({
        id: String(variant._id),
        name: variant.name,
        options: { ...(variant.options ?? {}) },
        sku: variant.sku ?? "",
        barcode: variant.barcode ?? "",
        price: index === 0 && changes.price !== undefined ? changes.price : variant.price,
        sale_price: index === 0 && changes.sale_price !== undefined ? (changes.sale_price ?? "") : (variant.sale_price ?? ""),
        track: variant.track_stock,
        quantity: "",
        weight: text(variant.weight),
        length: text(variant.length),
        width: text(variant.width),
        height: text(variant.height),
        image: variant.image ? String(variant.image) : "",
      })),
      taxable: product.taxable !== false,
      tax_rate: text(product.tax_rate),
      featured: changes.featured ?? product.featured ?? false,
      hot: product.hot ?? false,
      trending: product.trending ?? false,
      recommended: product.recommended ?? false,
      related_products: (product.related_products ?? []).map(String),
      requires_shipping: product.requires_shipping !== false,
      is_digital: product.is_digital ?? false,
      digital_file: product.digital_file ? String(product.digital_file) : "",
      download_limit: text(product.download_limit),
      download_days: text(product.download_days),
      expiry_date: localInput(product.expiry_date, timeZone),
      meta_title: changes.meta_title ?? product.meta_title ?? "",
      meta_keywords: product.meta_keywords ?? "",
      meta_description: changes.meta_description ?? product.meta_description ?? "",
      advanced: { focus_keyword: product.focus_keyword ?? "", robots_meta: product.robots_meta ?? "index, follow", canonical_url: product.canonical_url ?? "", schema_markup: product.schema_markup ?? "" },
      warehouse: "",
    };
  }
  const saved = await saveProduct(input, actor, timeZone);
  if (!saved.ok) return { ok: false, message: saved.error ?? Object.values(saved.fieldErrors ?? {})[0] ?? "The product could not be saved." };
  return { ok: true, id: saved.id, message: proposal.kind === "create" ? `Product "${input.name}" created${input.status === "draft" ? " as a draft" : ""}.` : `Product "${input.name}" updated.` };
}
