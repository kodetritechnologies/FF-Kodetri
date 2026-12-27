import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { toSlug } from "@/lib/cms/slug";
import { connectDb } from "@/lib/db";
import { mediaUrl, saveOptimizedBufferUpload, todayFolder } from "@/lib/files";
import { formId, type FormField, type FormRow } from "@/lib/forms/fields";
import { cleanModuleLayout } from "@/lib/modules/clean";
import {
  MIME_CHOICES,
  isSlugSource,
  mergeListColumns,
  type ModuleColumn,
  type ModuleField,
  type ModuleOption,
} from "@/lib/modules/fields";
import { toModuleInfo } from "@/lib/modules/load";
import { cleanRecordInput } from "@/lib/modules/values";
import { getWebsiteContext } from "@/lib/tenant/context";
import { Brand } from "@/models/Brand";
import { Blog } from "@/models/Blog";
import { Category } from "@/models/Category";
import { CustomField } from "@/models/CustomField";
import { Faq } from "@/models/Faq";
import { File as FileModel } from "@/models/File";
import { Form } from "@/models/Form";
import { ModuleDef } from "@/models/ModuleDef";
import { ModuleRecord } from "@/models/ModuleRecord";
import { Product } from "@/models/Product";
import { ProductVariant } from "@/models/ProductVariant";
import { Slider } from "@/models/Slider";
import { Status } from "@/models/Status";
import { resolveCatalogThemeSourceDir, resolveThemeDiskDir } from "./loader";

export interface ModuleSeedSpec {
  name: string;
  slug: string;
  icon: string;
  slugKey: string;
  publicPage?: boolean;
  sitemap?: boolean;
  layout: ModuleColumn[];
  records: Array<{ status?: "active" | "inactive"; values: Record<string, unknown> }>;
}

export interface ResolvedAsset {
  id: string;
  url: string;
  size: number;
  relativePath: string;
}

export type ThemeAssetResolver = (relPath: string) => Promise<ResolvedAsset | null>;

export const mkField = (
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

export const txt = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "input", label, name, { input_type: "text", max_digits: 10, allow_negative: false, ...extra });

export const num = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "input", label, name, { input_type: "number", max_digits: 10, allow_negative: false, ...extra });

export const area = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "textarea", label, name, extra);

export const html = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "ckeditor", label, name, { show_column: false, ...extra });

export const img = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "attachment", label, name, {
    attachment_type: "image",
    max_size_kb: 4096,
    mime_types: [...MIME_CHOICES.image],
    ...extra,
  });

export const sel = (id: string, label: string, name: string, options: ModuleOption[], extra: Partial<ModuleField> = {}) =>
  mkField(id, "dropdown", label, name, { dropdown_type: "custom", multiple: false, options, ...extra });

export const tog = (id: string, label: string, name: string, extra: Partial<ModuleField> = {}) =>
  mkField(id, "switch", label, name, { required: false, enable_search: false, ...extra });

export const col = (
  id: string,
  size: number,
  sections: Array<{ id: string; title: string; rows: Array<Array<[number, ModuleField]>> }>,
): ModuleColumn => ({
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

const isId = (value: string) => /^[0-9a-f]{24}$/i.test(value);

/**
 * Resolves a theme-local asset path (e.g. `assets/models/model-magenta.webp`) into the active
 * website's Media Library as an optimized WebP File record, reusing already-seeded files cleanly.
 */
export function createThemeAssetResolver(themeId: string): ThemeAssetResolver {
  const memo = new Map<string, Promise<ResolvedAsset | null>>();
  const siteCtx = getWebsiteContext();
  const folder = todayFolder();

  return (rawRel: string) => {
    const cleanRel = String(rawRel ?? "")
      .trim()
      .replace(/\\/g, "/")
      .replace(/^(\.\/)+/, "")
      .replace(/^\/+theme\//, "")
      .replace(/^\/+/, "");
    if (!cleanRel || /^(https?:|data:|blob:)/i.test(cleanRel)) return Promise.resolve(null);
    const key = cleanRel.toLowerCase();
    const cached = memo.get(key);
    if (cached) return cached;

    const job = (async (): Promise<ResolvedAsset | null> => {
      const diskDir =
        resolveThemeDiskDir(themeId, siteCtx?.websiteId, siteCtx?.adminId) ||
        resolveCatalogThemeSourceDir(themeId);
      if (!diskDir) return null;
      const absPath = path.join(diskDir, ...cleanRel.split("/"));
      if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) return null;

      await connectDb();
      const baseName = path.basename(absPath, path.extname(absPath));
      const cleanName = `${themeId}-${baseName}.webp`.replace(/[^\w.\- ()]+/g, "").slice(0, 120);

      const existing = await FileModel.findOne({ original_name: cleanName, kind: "image" }).lean();
      if (existing) {
        return {
          id: String(existing._id),
          url: mediaUrl(existing.path),
          size: existing.size,
          relativePath: existing.path,
        };
      }

      const buffer = await fs.promises.readFile(absPath);
      const uploadedBy = siteCtx?.adminId && isId(siteCtx.adminId) ? siteCtx.adminId : null;
      const item = await saveOptimizedBufferUpload({
        buffer,
        originalName: cleanName,
        folder,
        uploadedBy,
        format: "webp",
        quality: 84,
      });
      return {
        id: item.id,
        url: item.url,
        size: item.size,
        relativePath: item.path,
      };
    })();

    memo.set(key, job);
    return job;
  };
}

export async function freeModuleRecordSlug(moduleId: string, title: string): Promise<string> {
  const root = toSlug(title) || "record";
  for (let i = 0; i < 200; i++) {
    const candidate = i === 0 ? root : `${root}-${i}`;
    if (!(await ModuleRecord.exists({ module: moduleId, slug: candidate }))) return candidate;
  }
  return `${root}-${Date.now()}`;
}

async function resolveRecordAttachments(
  fields: ModuleField[],
  rawValues: Record<string, unknown>,
  resolveAsset?: ThemeAssetResolver,
): Promise<Record<string, unknown>> {
  const out = { ...rawValues };
  if (!resolveAsset) return out;
  const attachFields = fields.filter((f) => f.type === "attachment");
  for (const field of attachFields) {
    const candidate =
      (typeof out[field.name] === "string" ? out[field.name] : "") ||
      (field.name === "image" && typeof out.image_url === "string" ? out.image_url : "");
    if (!candidate || typeof candidate !== "string") continue;
    if (isId(candidate)) continue;
    if (/^(https?:|data:|blob:)/i.test(candidate)) continue;
    const asset = await resolveAsset(candidate);
    if (asset) out[field.name] = asset.id;
  }
  return out;
}

/**
 * Ensures each `ModuleSeedSpec` has its `ModuleDef` and starter `ModuleRecord` rows.
 * Resolves any local asset paths inside attachment fields into real WebP Media files.
 */
export async function seedModulesFromSpecs(
  specs: ModuleSeedSpec[],
  resolveAsset?: ThemeAssetResolver,
  options?: { upgradeModuleFields?: Set<string>; backfillEmptyAttachments?: boolean },
): Promise<{ modulesCreated: number; recordsCreated: number }> {
  await connectDb();
  let modulesCreated = 0;
  let recordsCreated = 0;

  for (const spec of specs) {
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
    } else if (options?.upgradeModuleFields?.has(spec.slug)) {
      const existingNames = new Set(((doc.fields ?? []) as Array<{ name?: string }>).map((f) => f.name));
      const needsUpdate = fields.some((f) => f.name && !existingNames.has(f.name));
      if (needsUpdate) {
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
        const prepared = await resolveRecordAttachments(info.fields, rec.values, resolveAsset);
        const { data, errors } = await cleanRecordInput(info, prepared, {});
        if (Object.keys(errors).length > 0) {
          throw new Error(`Invalid seed record for "${spec.slug}": ${Object.values(errors).join("; ")}`);
        }
        const slugSource = info.slugKey ? String(data[info.slugKey] ?? "") : "";
        const slug = await freeModuleRecordSlug(info.id, slugSource);
        await new ModuleRecord({
          module: doc._id,
          slug,
          status: rec.status ?? "active",
          data,
        }).save();
        recordsCreated++;
      }
    } else if (options?.backfillEmptyAttachments && resolveAsset) {
      const existingRows = await ModuleRecord.find({ module: doc._id, deleted_at: null });
      const bySlug = new Map(existingRows.map((row) => [row.slug, row]));
      const attachFields = info.fields.filter((f) => f.type === "attachment");
      if (attachFields.length > 0) {
        for (const rec of spec.records) {
          const titleVal = info.slugKey ? String(rec.values[info.slugKey] ?? "") : "";
          const row = bySlug.get(toSlug(titleVal));
          if (!row) continue;
          const current = { ...((row.data ?? {}) as Record<string, unknown>) };
          let changed = false;
          for (const af of attachFields) {
            const cur = current[af.name];
            if (typeof cur === "string" && isId(cur)) continue;
            const rawAsset =
              (typeof rec.values[af.name] === "string" ? rec.values[af.name] : "") ||
              (af.name === "image" && typeof rec.values.image_url === "string" ? rec.values.image_url : "");
            if (typeof rawAsset === "string" && rawAsset && !isId(rawAsset)) {
              const resolved = await resolveAsset(rawAsset);
              if (resolved) {
                current[af.name] = resolved.id;
                changed = true;
              }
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
  }

  return { modulesCreated, recordsCreated };
}

export interface CustomFieldSpecInput {
  label: string;
  name: string;
  type: "text" | "textarea" | "number" | "file";
  fileReturnType?: "url" | "id" | "array";
  defaultValue?: string;
}

export async function ensureCustomFieldGroup(input: {
  name: string;
  slug: string;
  module: "pages" | "blog" | "products";
  fields: CustomFieldSpecInput[];
}): Promise<boolean> {
  await connectDb();
  const slug = toSlug(input.slug);
  const defs = input.fields.map((f, idx) => ({
    id: `cf_${slug}_${idx + 1}`,
    label: f.label,
    name: f.name,
    type: f.type,
    default_value: f.defaultValue ?? "",
    required: false,
    char_limit: 0,
    file_return_type: f.type === "file" ? (f.fileReturnType ?? "url") : "url",
    upload_length: f.type === "file" && f.fileReturnType === "array" ? 10 : 0,
    max_size_mb: f.type === "file" ? 10 : 0,
  }));

  const existing = await CustomField.findOne({ slug, deleted_at: null });
  if (!existing) {
    await new CustomField({
      name: input.name,
      slug,
      module: input.module,
      fields: defs,
    }).save();
    return true;
  }
  const existingNames = new Set(((existing.fields ?? []) as Array<{ name?: string }>).map((f) => f.name));
  const missing = defs.filter((d) => !existingNames.has(d.name));
  if (missing.length > 0) {
    existing.set({ fields: [...(existing.fields as unknown[]), ...missing] });
    existing.markModified("fields");
    await existing.save();
  }
  return false;
}

export async function ensureCategories(
  type: string,
  items: Array<{ name: string; slug: string; isFeatured?: boolean; imagePath?: string }>,
  resolveAsset?: ThemeAssetResolver,
): Promise<{ created: number; bySlug: Map<string, string> }> {
  await connectDb();
  let created = 0;
  const bySlug = new Map<string, string>();
  for (const item of items) {
    const slug = toSlug(item.slug || item.name);
    let doc = await Category.findOne({ slug }).lean();
    if (!doc) {
      const asset = item.imagePath && resolveAsset ? await resolveAsset(item.imagePath) : null;
      const saved = await new Category({
        name: item.name,
        slug,
        type: type.toLowerCase(),
        featured_image: asset?.id ?? null,
        is_featured: Boolean(item.isFeatured),
      }).save();
      doc = saved.toObject();
      created++;
    }
    bySlug.set(slug, String(doc._id));
  }
  return { created, bySlug };
}

export async function ensureBrands(
  items: Array<{ name: string; slug: string; imagePath?: string }>,
  resolveAsset?: ThemeAssetResolver,
): Promise<number> {
  await connectDb();
  let created = 0;
  for (const item of items) {
    const slug = toSlug(item.slug || item.name);
    if (await Brand.exists({ slug })) continue;
    const asset = item.imagePath && resolveAsset ? await resolveAsset(item.imagePath) : null;
    await new Brand({
      name: item.name,
      slug,
      featured_image: asset?.id ?? null,
    }).save();
    created++;
  }
  return created;
}

export async function ensureFaq(input: {
  slug: string;
  title: string;
  items: Array<{ question: string; answer: string }>;
}): Promise<number> {
  await connectDb();
  const slug = toSlug(input.slug);
  if (await Faq.exists({ slug, deleted_at: null })) return 0;
  await new Faq({
    title: input.title,
    slug,
    question_answers: input.items.map((item) => ({ ques: item.question, ans: item.answer })),
  }).save();
  return 1;
}

export async function ensureSlider(
  input: {
    slug: string;
    name: string;
    view?: "desktop" | "mobile" | "both";
    slides: Array<{ heading: string; description: string; link: string; imagePath: string; altText?: string }>;
  },
  resolveAsset: ThemeAssetResolver,
): Promise<number> {
  await connectDb();
  const slug = toSlug(input.slug);
  if (await Slider.exists({ slug, deleted_at: null })) return 0;
  const content: Array<{
    heading: string;
    description: string;
    link: string;
    order: number;
    image: string;
    file_path: string;
    size: number;
    alt_text: string;
  }> = [];

  for (let i = 0; i < input.slides.length; i++) {
    const slide = input.slides[i];
    const asset = await resolveAsset(slide.imagePath);
    if (!asset) continue;
    content.push({
      heading: slide.heading,
      description: slide.description,
      link: slide.link,
      order: i + 1,
      image: asset.id,
      file_path: asset.relativePath,
      size: asset.size,
      alt_text: slide.altText || slide.heading,
    });
  }
  if (content.length === 0) return 0;
  await new Slider({
    name: input.name,
    slug,
    view: input.view ?? "both",
    content,
  }).save();
  return 1;
}

export async function ensureForm(input: {
  name: string;
  slug: string;
  successMessage?: string;
  fields: Array<{
    type: FormField["type"];
    name: string;
    label: string;
    placeholder?: string;
    required?: boolean;
    width?: number;
    value?: string;
    rows?: number;
    options?: Array<{ label: string; value: string }>;
  }>;
}): Promise<number> {
  await connectDb();
  const slug = toSlug(input.slug);
  if (await Form.exists({ slug, deleted_at: null })) return 0;
  const rows: FormRow[] = [];
  for (const spec of input.fields) {
    rows.push({
      id: formId("row"),
      type: "row-layout",
      columns: [
        {
          id: formId("col"),
          width: spec.width ?? 12,
          fields: [
            {
              id: formId("field"),
              type: spec.type,
              name: spec.name,
              label: spec.label,
              placeholder: spec.placeholder ?? spec.label,
              required: spec.required === true,
              field_id: "",
              field_class: "form-control",
              searchable: false,
              allow_export: true,
              ...(spec.rows ? { rows: spec.rows } : {}),
              ...(spec.value !== undefined ? { value: spec.value } : {}),
              ...(spec.options ? { options: spec.options } : {}),
            },
          ],
        },
      ],
    });
  }
  await new Form({
    name: input.name,
    slug,
    success_message: input.successMessage ?? "Thank you! Your inquiry has been received.",
    content: rows,
  }).save();
  return 1;
}

export async function ensureBlogs(
  items: Array<{
    name: string;
    slug: string;
    content: string;
    categorySlugs?: string[];
    imagePath?: string;
    featured?: boolean;
  }>,
  resolveAsset?: ThemeAssetResolver,
): Promise<number> {
  await connectDb();
  let created = 0;
  const catIdsBySlug = new Map<string, string>();
  const cats = await Category.find({ type: "blog" }).select("slug").lean();
  for (const c of cats) catIdsBySlug.set(c.slug, String(c._id));

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const slug = toSlug(item.slug || item.name);
    if (await Blog.exists({ slug, deleted_at: null })) continue;
    const asset = item.imagePath && resolveAsset ? await resolveAsset(item.imagePath) : null;
    const categoryIds = (item.categorySlugs ?? [])
      .map((s) => catIdsBySlug.get(toSlug(s)))
      .filter((id): id is string => Boolean(id));
    await new Blog({
      name: item.name,
      slug,
      content: item.content,
      categories: categoryIds,
      featured_image: asset?.id ?? null,
      featured: Boolean(item.featured),
      published_at: new Date(Date.now() - i * 86400000),
    }).save();
    created++;
  }
  return created;
}

export interface ProductSeedInput {
  name: string;
  slug: string;
  shortDescription?: string;
  description?: string;
  price: number;
  mrp?: number;
  categorySlugs?: string[];
  imagePath?: string;
  galleryPaths?: string[];
  featured?: boolean;
  hot?: boolean;
  trending?: boolean;
  recommended?: boolean;
  sku?: string;
  customFields?: Record<string, string | number>;
  customFieldFiles?: Record<string, string>;
}

export async function ensureProducts(
  items: ProductSeedInput[],
  categoryMap: Map<string, string>,
  resolveAsset: ThemeAssetResolver,
): Promise<number> {
  await connectDb();
  await Status.findOne({ group: "content", slug: "published" }).lean();
  let created = 0;

  for (let idx = 0; idx < items.length; idx++) {
    const item = items[idx];
    const slug = toSlug(item.slug || item.name);
    const existingProduct = await Product.findOne({ slug, deleted_at: null }).lean();
    if (existingProduct) continue;

    const featuredAsset = item.imagePath ? await resolveAsset(item.imagePath) : null;
    const galleryIds: string[] = [];
    for (const gp of item.galleryPaths ?? []) {
      const a = await resolveAsset(gp);
      if (a) galleryIds.push(a.id);
    }

    const customFields: Record<string, unknown> = { ...(item.customFields ?? {}) };
    if (item.customFieldFiles) {
      for (const [cfKey, relPath] of Object.entries(item.customFieldFiles)) {
        if (!relPath) continue;
        const asset = await resolveAsset(relPath);
        if (asset) customFields[cfKey] = asset.id;
      }
    }

    const catIds = (item.categorySlugs ?? [])
      .map((s) => categoryMap.get(toSlug(s)))
      .filter((id): id is string => Boolean(id));

    const mrp = item.mrp && item.mrp > item.price ? item.mrp : item.price;
    const onSale = mrp > item.price;
    const sku = item.sku || `SKU-${slug.slice(0, 24).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const prod = await new Product({
      name: item.name,
      slug,
      type: "simple",
      short_description: item.shortDescription ?? "",
      description: item.description ?? "",
      status: "published",
      published_at: new Date(Date.now() - idx * 60000),
      categories: catIds,
      featured_image: featuredAsset?.id ?? null,
      gallery: galleryIds,
      attributes: [],
      taxable: true,
      featured: Boolean(item.featured),
      hot: Boolean(item.hot),
      trending: Boolean(item.trending),
      recommended: Boolean(item.recommended),
      requires_shipping: true,
      price_min: item.price,
      price_max: item.price,
      stock: null,
      on_sale: onSale,
      custom_fields: customFields,
    }).save();

    await new ProductVariant({
      product: prod._id,
      is_default: true,
      name: item.name,
      options: {},
      sku,
      price: mrp,
      sale_price: onSale ? item.price : null,
      track_stock: false,
      stock: 0,
      image: featuredAsset?.id ?? null,
      position: 0,
    }).save();

    created++;
  }

  return created;
}
