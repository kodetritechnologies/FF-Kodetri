import "server-only";
import { aiComplete, brandContext, readJson } from "@/lib/ai";
import { connectDb } from "@/lib/db";
import { resolveActiveTheme, type LoadedTheme } from "@/lib/theme/loader";
import { Faq } from "@/models/Faq";
import { Form } from "@/models/Form";
import { Slider } from "@/models/Slider";
import { BLOCKS, blockDef, createBlock, createSection, createThemeSection } from "./blocks";
import { emptyStyle, LIMITS, newId, type Column, type PropValue, type Section } from "./types";
import { cleanLayout, layoutText } from "./validate";

/**
 * The visual editor's AI Page Designer. The AI answers with sections made of the editor's own
 * block types (or the active theme's sections); the answer is checked like a saved layout,
 * so it can only contain what the editor itself can make.
 */

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

const MAX_SECTIONS = 12;

async function systemPrompt(current: Section[], theme: LoadedTheme | null): Promise<string> {
  await connectDb();
  const [sliders, faqs, forms, brand] = await Promise.all([
    Slider.find({ deleted_at: null }).select("slug name").lean(),
    Faq.find({ deleted_at: null }).select("slug title").lean(),
    Form.find({ deleted_at: null }).select("slug name").lean(),
    brandContext(),
  ]);
  const blocks = BLOCKS.filter((block) => block.type !== "html").map((block) => ({ type: block.type, about: block.description, props: block.defaults }));
  const themeSections = theme
    ? [...theme.sections.values()].map(({ def }) => ({
        type: def.type,
        name: def.name,
        fields: def.fields.filter((field) => ["text", "rich", "link", "list", "optional"].includes(field.kind)).map((field) => ({ name: field.name, kind: field.kind, label: field.label, ...(field.kind === "list" ? { item_fields: (field.fields ?? []).map((sub) => sub.name) } : {}) })),
      }))
    : [];
  const outline = current.length ? layoutText(current).slice(0, 1500) : "(the page is empty)";
  return [
    "You are the AI Page Designer of a website builder. You design or change a web page from the admin's request.",
    brand,
    `Blocks you may use (each with its props and their default values; keep the same prop names and value types): ${JSON.stringify(blocks)}`,
    themeSections.length ? `The website's theme also has ready-made sections; prefer them for a consistent look: ${JSON.stringify(themeSections)}` : "",
    sliders.length ? `Sliders (for the slider block's "slug"): ${sliders.map((item) => `${item.slug} (${item.name})`).join(", ")}` : "There are no sliders: do not use the slider block.",
    faqs.length ? `FAQs (for the faq block's "slug"): ${faqs.map((item) => `${item.slug} (${item.title})`).join(", ")}` : "There are no FAQs: do not use the faq block.",
    forms.length ? `Forms (for the form block's "slug"): ${forms.map((item) => `${item.slug} (${item.name})`).join(", ")}` : "There are no forms: use the contact block for contact forms.",
    `Text on the current page: ${outline}`,
    "Answer with JSON only:",
    JSON.stringify({
      reply: "one or two friendly sentences about what you made",
      sections: [
        { background: "#hex or empty", color: "#hex text colour or empty", paddingY: "0-10 (rem)", minHeight: "px or 0", columns: [{ width: "1-12 (twelfths on desktop)", blocks: [{ type: "block type", props: {} }] }] },
        { theme: "theme:<section> (only for theme sections)", props: { "<field name>": "value; lists are arrays of objects with the item fields" } },
      ],
    }),
    `Rules: at most ${MAX_SECTIONS} sections and 4 columns per section. Write real, specific text for this website (no lorem ipsum). Leave image props empty unless the admin gave an address. When the admin only asks a question, answer in "reply" and send "sections": [].`,
  ]
    .filter(Boolean)
    .join("\n");
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** One section of the AI's answer → an editor section (before the full check). */
function toSection(input: unknown, theme: LoadedTheme | null): Section | null {
  if (!isObject(input)) return null;
  if (typeof input.theme === "string") {
    const entry = theme?.sections.get(input.theme.replace(/^theme:/, "")) ?? [...(theme?.sections.values() ?? [])].find((item) => item.def.type === input.theme);
    if (!entry) return null;
    const defaults = Object.fromEntries(entry.def.fields.map((field) => [field.name, field.defaultValue as PropValue]));
    return createThemeSection(entry.def.type, { ...defaults, ...(isObject(input.props) ? (input.props as Record<string, PropValue>) : {}) });
  }
  const columnsIn = (Array.isArray(input.columns) ? input.columns : []).slice(0, 4);
  const columns: Column[] = columnsIn
    .map((column): Column | null => {
      if (!isObject(column)) return null;
      const width = Math.min(12, Math.max(1, Math.round(Number(column.width)) || Math.floor(12 / Math.max(1, columnsIn.length))));
      const blocks = (Array.isArray(column.blocks) ? column.blocks : [])
        .slice(0, LIMITS.blocksPerColumn)
        .filter((block): block is Record<string, unknown> => isObject(block) && typeof block.type === "string" && block.type !== "html" && !!blockDef(block.type))
        .map((block) => createBlock(String(block.type), isObject(block.props) ? (block.props as Record<string, PropValue>) : {}));
      return { id: newId(), width: { desktop: width, tablet: columnsIn.length >= 3 ? 6 : width, mobile: 12 }, align: "start", style: emptyStyle(), blocks };
    })
    .filter((column): column is Column => column !== null && column.blocks.length > 0);
  if (columns.length === 0) return null;
  return createSection(columns, {
    minHeight: Math.min(1200, Math.max(0, Number(input.minHeight) || 0)),
    verticalAlign: Number(input.minHeight) > 0 ? "center" : "start",
    style: emptyStyle({ paddingY: Math.min(10, Math.max(0, Number(input.paddingY) || 3)), background: String(input.background ?? ""), color: String(input.color ?? "") }),
  });
}

/** Sends the conversation to the AI; returns its reply and the checked sections. */
export async function designWithAi(input: { message: string; history: ChatTurn[]; current: Section[]; adminId: string }): Promise<{ reply: string; sections: Section[] }> {
  const theme = await resolveActiveTheme();
  const history = input.history
    .slice(-8)
    .map((turn) => `${turn.role === "user" ? "Admin" : "You"}: ${String(turn.content).slice(0, 2000)}`)
    .join("\n");
  const answer = await aiComplete({
    system: await systemPrompt(input.current, theme),
    prompt: history ? `Conversation so far:\n${history}\n\nAdmin: ${input.message}` : input.message,
    maxTokens: 6000,
    adminId: input.adminId,
  });
  const json = readJson<{ reply?: unknown; sections?: unknown }>(answer);
  const raw = (Array.isArray(json.sections) ? json.sections : []).slice(0, MAX_SECTIONS).map((item) => toSection(item, theme)).filter((section): section is Section => section !== null);
  return { reply: String(json.reply ?? "").slice(0, 1000) || (raw.length ? "Here is a design for you." : "I could not make a design from that. Please describe the page in more detail."), sections: cleanLayout(raw, theme) };
}
