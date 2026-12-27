"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { FieldNote, FormMessage, SubmitButton, keptChecked, keptValue, useFormAction } from "@/components/admin/form";
import { CustomFieldCards } from "@/components/admin/custom-field-cards";
import { ImageField } from "@/components/admin/image-field";
import type { CustomFieldGroupView } from "@/lib/custom-fields/types";
import { Modal } from "@/components/admin/modal";
import { RichText } from "@/components/admin/rich-text";
import { CategoryTree, type CategoryNode } from "@/components/cms/category-tree";
import { FeaturedImage } from "@/components/cms/featured-image";
import { SeoFields } from "@/components/cms/seo-fields";
import { SlugField } from "@/components/cms/slug-field";
import { TagPicker, type TagOption } from "@/components/cms/tag-picker";
import { toast } from "@/lib/confirm";
import { saveProductAction, setVariantStockAction } from "./actions";
import type { ProductAiResult } from "./ai-actions";
import { ProductAiAssistant } from "./ai-assistant";

type FieldFile = { id: string; url: string; name: string; isImage: boolean };
type Access = { canUpload: boolean; canDelete: boolean; siteUrl: string };

export interface VariantRow {
  key: number;
  id?: string;
  name: string;
  options: Record<string, string>;
  sku: string;
  barcode: string;
  price: string;
  sale_price: string;
  track: boolean;
  quantity: string;
  /** Saved stock (existing variants): total and per warehouse. */
  stock?: number;
  warehouses?: Array<{ id: string; name: string; quantity: number }>;
  weight: string;
  length: string;
  width: string;
  height: string;
  image: FieldFile | null;
}

export interface ProductValues {
  id?: string;
  name: string;
  slug: string;
  type: "simple" | "variable";
  shortDescription: string;
  description: string;
  status: string;
  publishedAt: string;
  categories: string[];
  tags: Array<{ id: string; name: string }>;
  brand: string;
  featuredImage: { id: string; url: string } | null;
  gallery: FieldFile[];
  attributes: Array<{ name: string; values: string[] }>;
  variants: VariantRow[];
  taxable: boolean;
  taxRate: string;
  featured: boolean;
  hot: boolean;
  trending: boolean;
  recommended: boolean;
  related: string[];
  requiresShipping: boolean;
  isDigital: boolean;
  digitalFile: FieldFile | null;
  downloadLimit: string;
  downloadDays: string;
  expiryDate: string;
  metaTitle: string;
  metaKeywords: string;
  metaDescription: string;
  focusKeyword: string;
  robots: string;
  canonical: string;
  schema: string;
}

const STATUSES = [
  { value: "draft", label: "Draft" },
  { value: "published", label: "Published" },
  { value: "coming_soon", label: "Coming Soon" },
  { value: "archived", label: "Archived" },
];

const emptyRow = (key: number, patch: Partial<VariantRow> = {}): VariantRow => ({
  key,
  name: "",
  options: {},
  sku: "",
  barcode: "",
  price: "",
  sale_price: "",
  track: true,
  quantity: "",
  weight: "",
  length: "",
  width: "",
  height: "",
  image: null,
  ...patch,
});

/** Every combination of the attribute values: Color × Size. */
function combinations(attributes: Array<{ name: string; values: string[] }>): Array<Record<string, string>> {
  return attributes
    .filter((attribute) => attribute.name && attribute.values.length)
    .reduce<Array<Record<string, string>>>((list, attribute) => list.flatMap((combo) => attribute.values.map((value) => ({ ...combo, [attribute.name]: value }))), [{}])
    .filter((combo) => Object.keys(combo).length);
}
/** Puts a value into a form field the way typing would, so React state and listeners follow. */
function fillField(form: HTMLFormElement | null, name: string, value: string) {
  const field = form?.elements.namedItem(name);
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement || field instanceof HTMLSelectElement)) return;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value")?.set?.call(field, value);
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
}

const comboKey = (options: Record<string, string>) => Object.entries(options).sort().map(([k, v]) => `${k}=${v}`).join("|");

export function ProductForm({
  values,
  siteName,
  siteUrl,
  categories,
  canAddCategory,
  tagSuggestions,
  brands,
  products,
  warehouses,
  canStock,
  fileAccess,
  customFields = [],
  aiReady = false,
}: {
  values: ProductValues;
  siteName: string;
  siteUrl: string;
  categories: CategoryNode[];
  canAddCategory: boolean;
  tagSuggestions: Array<{ id: string; name: string }>;
  brands: Array<{ id: string; name: string }>;
  products: Array<{ id: string; name: string }>;
  warehouses: Array<{ id: string; name: string; isDefault: boolean }>;
  canStock: boolean;
  fileAccess: Access;
  customFields?: CustomFieldGroupView[];
  aiReady?: boolean;
}) {
  const [state, action, fieldsKey] = useFormAction(saveProductAction);
  const errors = state.fieldErrors ?? {};
  const kept = (name: string, fallback: string) => keptValue(state, name, fallback);
  const editing = Boolean(values.id);
  const nextKey = useRef(1000);
  const [type, setType] = useState(values.type);
  const [status, setStatus] = useState(values.status);
  const [attributes, setAttributes] = useState(values.attributes.length ? values.attributes : []);
  const [valueDrafts, setValueDrafts] = useState<Record<number, string>>({});
  const [simple, setSimple] = useState<VariantRow>(values.type === "simple" && values.variants[0] ? values.variants[0] : emptyRow(0));
  const [rows, setRows] = useState<VariantRow[]>(values.type === "variable" ? values.variants : []);
  const [isDigital, setIsDigital] = useState(values.isDigital);
  const [stockRow, setStockRow] = useState<VariantRow | null>(null);
  const [stockDraft, setStockDraft] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);
  // AI drafts for the rich text boxes and tags: a new key rebuilds that box with the draft.
  // A draft counts only until the next save attempt, whose answer then wins.
  const [aiShort, setAiShort] = useState<{ key: number; html: string; state: typeof state } | null>(null);
  const [aiLong, setAiLong] = useState<{ key: number; html: string; state: typeof state } | null>(null);
  const tagsNow = useRef<TagOption[]>(values.tags);
  const [aiTags, setAiTags] = useState<{ key: number; tags: TagOption[] } | null>(null);

  const variants = useMemo(() => (type === "simple" ? [simple] : rows), [type, simple, rows]);
  const patchRow = (key: number, change: Partial<VariantRow>) => {
    if (type === "simple") setSimple((row) => ({ ...row, ...change }));
    else setRows((list) => list.map((row) => (row.key === key ? { ...row, ...change } : row)));
  };

  const generate = () => {
    const combos = combinations(attributes);
    if (!combos.length) return toast("error", "Add an attribute with at least one value first.");
    setRows((list) => {
      const byKey = new Map(list.map((row) => [comboKey(row.options), row]));
      return combos.map((options) => byKey.get(comboKey(options)) ?? emptyRow(nextKey.current++, { options, name: Object.values(options).join(" / ") }));
    });
  };

  const payload = useMemo(
    () =>
      JSON.stringify(
        variants.map((row) => ({
          id: row.id,
          name: row.name,
          options: row.options,
          sku: row.sku,
          barcode: row.barcode,
          price: row.price,
          sale_price: row.sale_price,
          track: row.track,
          quantity: row.quantity,
          weight: row.weight,
          length: row.length,
          width: row.width,
          height: row.height,
        })),
      ),
    [variants],
  );

  const readCurrent = () => {
    const form = formRef.current ? new FormData(formRef.current) : null;
    const prices = variants.map((row) => Number(row.sale_price || row.price)).filter((price) => price > 0);
    return {
      name: String(form?.get("name") ?? ""),
      short: String(form?.get("short_description") ?? ""),
      long: String(form?.get("content") ?? ""),
      price: prices.length ? (Math.min(...prices) === Math.max(...prices) ? String(prices[0]) : `${Math.min(...prices)} to ${Math.max(...prices)}`) : "",
      attributes: type === "variable" ? attributes.filter((item) => item.name).map((item) => `${item.name}: ${item.values.join(", ")}`).join("; ") : "",
    };
  };

  const applyAi = (result: ProductAiResult) => {
    const form = formRef.current;
    if (result.name) fillField(form, "name", result.name);
    if (result.short) setAiShort((old) => ({ key: (old?.key ?? 0) + 1, html: result.short!, state }));
    if (result.long) setAiLong((old) => ({ key: (old?.key ?? 0) + 1, html: result.long!, state }));
    if (result.seo) {
      if (result.seo.metaTitle) fillField(form, "meta_title", result.seo.metaTitle);
      if (result.seo.metaDescription) fillField(form, "meta_description", result.seo.metaDescription);
      if (result.seo.metaKeywords) fillField(form, "meta_keywords", result.seo.metaKeywords);
      if (result.seo.focusKeyword) fillField(form, "focus_keyword", result.seo.focusKeyword);
    }
    if (result.tags?.length) {
      const known = [...tagsNow.current, ...tagSuggestions];
      const merged = [...tagsNow.current];
      for (const name of result.tags) {
        if (merged.some((tag) => tag.name.toLowerCase() === name.toLowerCase())) continue;
        merged.push(known.find((tag) => tag.name.toLowerCase() === name.toLowerCase()) ?? { id: "", name });
      }
      tagsNow.current = merged;
      setAiTags((old) => ({ key: (old?.key ?? 0) + 1, tags: merged }));
    }
    for (const category of result.categories ?? []) {
      const box = form?.querySelector<HTMLInputElement>(`input[name="categories"][value="${category.id}"]`);
      if (box && !box.checked) box.click();
    }
    if (result.brand) fillField(form, "brand", result.brand.id);
    toast("success", "AI drafts added to the form. Check them, then save.");
  };

  const stockCell = (row: VariantRow) => {
    if (!row.track) return <span className="badge bg-info-subtle text-info">Unlimited</span>;
    if (!row.id)
      return (
        <input
          type="number"
          min={0}
          step={1}
          className="form-control form-control-sm"
          style={{ width: 90 }}
          aria-label="Starting stock"
          placeholder="0"
          value={row.quantity}
          onChange={(event) => patchRow(row.key, { quantity: event.target.value })}
        />
      );
    return (
      <span className="d-inline-flex align-items-center gap-1 text-nowrap">
        <strong data-testid="variant-stock">{row.stock ?? 0}</strong>
        {canStock ? (
          <button
            type="button"
            className="btn btn-sm btn-link p-0"
            onClick={() => {
              setStockRow(row);
              setStockDraft(Object.fromEntries(warehouses.map((warehouse) => [warehouse.id, String(row.warehouses?.find((item) => item.id === warehouse.id)?.quantity ?? 0)])));
            }}
          >
            Manage
          </button>
        ) : null}
      </span>
    );
  };

  return (
    <form ref={formRef} action={action} noValidate>
      <FormMessage state={state} />
      {values.id ? <input type="hidden" name="id" value={values.id} /> : null}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="attributes" value={JSON.stringify(type === "variable" ? attributes : [])} />
      <input type="hidden" name="variants" value={payload} />

      <div className="row g-3" key={fieldsKey}>
        <div className="col-lg-8">
          <div className="card mb-3">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Main Details of Product</span>
              <ProductAiAssistant ready={aiReady} hasCategories={categories.length > 0} hasBrands={brands.length > 0} readCurrent={readCurrent} onApply={applyAi} />
            </div>
            <div className="card-body u-stack">
              <div>
                <label htmlFor="name" className="form-label">
                  Product Title <span className="text-danger">*</span>
                </label>
                <input id="name" name="name" className={`form-control ${errors.name ? "is-invalid" : ""}`} maxLength={200} defaultValue={kept("name", values.name)} />
                <FieldNote state={state} name="name" />
              </div>
              <div>
                <div className="form-label">
                  Short Description <span className="text-danger">*</span>
                </div>
                <RichText key={`short-${aiShort?.key ?? 0}`} name="short_description" defaultValue={aiShort?.state === state ? aiShort.html : kept("short_description", values.shortDescription)} minHeight={120} ariaLabel="Short Description" />
                <FieldNote state={state} name="short_description" />
              </div>
              <div>
                <div className="form-label">Long Description</div>
                <RichText key={`long-${aiLong?.key ?? 0}`} name="content" defaultValue={aiLong?.state === state ? aiLong.html : kept("content", values.description)} minHeight={260} ariaLabel="Long Description" />
              </div>
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>{type === "variable" ? "Variants" : "Pricing & Inventory"}</span>
              <div className="form-check form-switch mb-0">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="enable_variants"
                  checked={type === "variable"}
                  onChange={(event) => setType(event.target.checked ? "variable" : "simple")}
                />
                <label className="form-check-label small" htmlFor="enable_variants">
                  Enable Variants
                </label>
              </div>
            </div>
            <div className="card-body u-stack">
              {editing && type !== values.type ? <div className="alert alert-warning small mb-0">Changing the product type replaces its variants when you save; their warehouse stock is removed.</div> : null}
              {type === "simple" ? (
                <>
                  <div className="row g-2">
                    <div className="col-md-6">
                      <label htmlFor="price" className="form-label">
                        Price (MRP) <span className="text-danger">*</span>
                      </label>
                      <input id="price" type="number" min={0} step="0.01" className={`form-control ${errors.price ? "is-invalid" : ""}`} value={simple.price} onChange={(event) => patchRow(0, { price: event.target.value })} />
                      <FieldNote state={state} name="price" />
                    </div>
                    <div className="col-md-6">
                      <label htmlFor="sale_price" className="form-label">
                        Discounted Price
                      </label>
                      <input id="sale_price" type="number" min={0} step="0.01" className={`form-control ${errors.sale_price ? "is-invalid" : ""}`} value={simple.sale_price} onChange={(event) => patchRow(0, { sale_price: event.target.value })} />
                      <FieldNote state={state} name="sale_price" />
                    </div>
                    <div className="col-md-4">
                      <label htmlFor="sku" className="form-label">
                        SKU
                      </label>
                      <input id="sku" className="form-control" maxLength={64} value={simple.sku} onChange={(event) => patchRow(0, { sku: event.target.value })} />
                    </div>
                    <div className="col-md-4">
                      <label htmlFor="barcode" className="form-label">
                        Barcode
                      </label>
                      <input id="barcode" className="form-control" maxLength={64} placeholder="ISBN, UPC, GTIN, etc." value={simple.barcode} onChange={(event) => patchRow(0, { barcode: event.target.value })} />
                    </div>
                    <div className="col-md-4">
                      <div className="form-label">Quantity</div>
                      <div className="d-flex align-items-center gap-2">
                        {stockCell(simple)}
                        <div className="form-check mb-0">
                          <input className="form-check-input" type="checkbox" id="track_simple" checked={!simple.track} onChange={(event) => patchRow(0, { track: !event.target.checked })} />
                          <label className="form-check-label small" htmlFor="track_simple">
                            Unlimited
                          </label>
                        </div>
                      </div>
                      <FieldNote state={state} name="quantity" />
                    </div>
                    <div className="col-md-3">
                      <label htmlFor="weight" className="form-label">
                        Weight (kg)
                      </label>
                      <input id="weight" type="number" min={0} step="0.001" className="form-control" value={simple.weight} onChange={(event) => patchRow(0, { weight: event.target.value })} />
                    </div>
                    {(["length", "width", "height"] as const).map((dimension) => (
                      <div className="col-md-3" key={dimension}>
                        <label htmlFor={dimension} className="form-label text-capitalize">
                          {dimension} (cm)
                        </label>
                        <input id={dimension} type="number" min={0} step="0.1" className="form-control" value={simple[dimension]} onChange={(event) => patchRow(0, { [dimension]: event.target.value })} />
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <div className="u-stack" data-testid="attributes">
                    {attributes.map((attribute, index) => (
                      <div key={index} className="border rounded p-2">
                        <div className="d-flex gap-2 mb-2">
                          <input
                            className="form-control form-control-sm"
                            placeholder="Attribute name (e.g. Color)"
                            aria-label={`Attribute ${index + 1} name`}
                            value={attribute.name}
                            onChange={(event) => setAttributes((list) => list.map((item, i) => (i === index ? { ...item, name: event.target.value } : item)))}
                          />
                          <button type="button" className="btn btn-sm btn-outline-danger" aria-label={`Remove attribute ${index + 1}`} onClick={() => setAttributes((list) => list.filter((_, i) => i !== index))}>
                            <i className="bi bi-trash" aria-hidden="true" />
                          </button>
                        </div>
                        <div className="d-flex flex-wrap gap-1 align-items-center">
                          {attribute.values.map((value) => (
                            <span key={value} className="badge bg-primary-subtle text-primary d-inline-flex align-items-center gap-1">
                              {value}
                              <button
                                type="button"
                                className="btn-close btn-close-sm"
                                style={{ fontSize: "0.5rem" }}
                                aria-label={`Remove ${value}`}
                                onClick={() => setAttributes((list) => list.map((item, i) => (i === index ? { ...item, values: item.values.filter((v) => v !== value) } : item)))}
                              />
                            </span>
                          ))}
                          <input
                            className="form-control form-control-sm"
                            style={{ maxWidth: 220 }}
                            placeholder="Type a value and press Enter (e.g. Red)"
                            aria-label={`Attribute ${index + 1} value`}
                            value={valueDrafts[index] ?? ""}
                            onChange={(event) => setValueDrafts((drafts) => ({ ...drafts, [index]: event.target.value }))}
                            onKeyDown={(event) => {
                              if (event.key !== "Enter" && event.key !== ",") return;
                              event.preventDefault();
                              const value = (valueDrafts[index] ?? "").trim();
                              if (!value) return;
                              setAttributes((list) => list.map((item, i) => (i === index && !item.values.includes(value) ? { ...item, values: [...item.values, value] } : item)));
                              setValueDrafts((drafts) => ({ ...drafts, [index]: "" }));
                            }}
                          />
                        </div>
                      </div>
                    ))}
                    <div className="d-flex gap-2">
                      <button type="button" className="btn btn-sm btn-outline-primary" disabled={attributes.length >= 5} onClick={() => setAttributes((list) => [...list, { name: "", values: [] }])}>
                        <i className="bi bi-plus-lg me-1" aria-hidden="true" />
                        Add Attribute
                      </button>
                      <button type="button" className="btn btn-sm btn-primary" onClick={generate}>
                        <i className="bi bi-magic me-1" aria-hidden="true" />
                        Generate Variants
                      </button>
                      <button type="button" className="btn btn-sm btn-light border" onClick={() => setRows((list) => [...list, emptyRow(nextKey.current++)])}>
                        Create Custom Variant
                      </button>
                    </div>
                  </div>
                  <FieldNote state={state} name="variants" />
                  <div className="table-responsive">
                    <table className="table table-sm align-middle small mb-0">
                      <thead>
                        <tr>
                          <th>Image</th>
                          <th>Variant</th>
                          <th>MRP *</th>
                          <th>Sale Price</th>
                          <th>Qty</th>
                          <th>SKU</th>
                          <th>Barcode</th>
                          <th>Weight (kg)</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {rows.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="text-center text-body-secondary py-3">
                              Add attributes and click Generate Variants, or create a custom variant.
                            </td>
                          </tr>
                        ) : (
                          rows.map((row, index) => (
                            <tr key={row.key} className={errors[`variant_${index}`] ? "table-danger" : undefined} data-testid="variant-row">
                              <td style={{ width: 70 }}>
                                <ImageField name={`variant_image_${index}`} initial={row.image ? [row.image] : []} access={fileAccess} buttonLabel="Image" />
                              </td>
                              <td style={{ minWidth: 150 }}>
                                <input className="form-control form-control-sm" aria-label={`Variant ${index + 1} name`} value={row.name} onChange={(event) => patchRow(row.key, { name: event.target.value })} />
                                {Object.keys(row.options).length ? <div className="text-body-secondary">{Object.entries(row.options).map(([k, v]) => `${k}: ${v}`).join(", ")}</div> : null}
                                {errors[`variant_${index}`] ? <div className="text-danger">{errors[`variant_${index}`]}</div> : null}
                              </td>
                              <td>
                                <input type="number" min={0} step="0.01" className="form-control form-control-sm" style={{ width: 90 }} aria-label={`Variant ${index + 1} price`} value={row.price} onChange={(event) => patchRow(row.key, { price: event.target.value })} />
                              </td>
                              <td>
                                <input type="number" min={0} step="0.01" className="form-control form-control-sm" style={{ width: 90 }} aria-label={`Variant ${index + 1} sale price`} value={row.sale_price} onChange={(event) => patchRow(row.key, { sale_price: event.target.value })} />
                              </td>
                              <td>
                                {stockCell(row)}
                                <div className="form-check mt-1">
                                  <input className="form-check-input" type="checkbox" id={`unlimited_${row.key}`} checked={!row.track} onChange={(event) => patchRow(row.key, { track: !event.target.checked })} />
                                  <label className="form-check-label" htmlFor={`unlimited_${row.key}`}>
                                    Unlimited
                                  </label>
                                </div>
                              </td>
                              <td>
                                <input className="form-control form-control-sm" style={{ width: 100 }} aria-label={`Variant ${index + 1} SKU`} value={row.sku} onChange={(event) => patchRow(row.key, { sku: event.target.value })} />
                              </td>
                              <td>
                                <input className="form-control form-control-sm" style={{ width: 100 }} aria-label={`Variant ${index + 1} barcode`} value={row.barcode} onChange={(event) => patchRow(row.key, { barcode: event.target.value })} />
                              </td>
                              <td>
                                <input type="number" min={0} step="0.001" className="form-control form-control-sm" style={{ width: 80 }} aria-label={`Variant ${index + 1} weight`} value={row.weight} onChange={(event) => patchRow(row.key, { weight: event.target.value })} />
                              </td>
                              <td>
                                <button type="button" className="btn btn-sm btn-ghost-danger" aria-label={`Remove variant ${index + 1}`} onClick={() => setRows((list) => list.filter((item) => item.key !== row.key))}>
                                  <i className="bi bi-trash" aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
              {variants.some((row) => !row.id && row.track) && warehouses.length > 0 ? (
                <div style={{ maxWidth: 360 }}>
                  <label htmlFor="warehouse" className="form-label small">
                    Inventory Source (starting stock goes to)
                  </label>
                  <select id="warehouse" name="warehouse" className="form-select form-select-sm" defaultValue={warehouses.find((item) => item.isDefault)?.id ?? warehouses[0]?.id}>
                    {warehouses.map((warehouse) => (
                      <option key={warehouse.id} value={warehouse.id}>
                        {warehouse.name}
                        {warehouse.isDefault ? " (default)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              ) : variants.some((row) => !row.id && row.track) ? (
                <div className="small text-body-secondary">Starting stock goes to a &quot;Main Warehouse&quot; that is created for you.</div>
              ) : null}
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark d-flex justify-content-between align-items-center">
              <span>Digital Product</span>
              <div className="form-check form-switch mb-0">
                <input className="form-check-input" type="checkbox" id="is_digital" name="is_digital" defaultChecked={keptChecked(state, "is_digital", values.isDigital)} onChange={(event) => setIsDigital(event.target.checked)} />
                <label className="form-check-label small" htmlFor="is_digital">
                  Buyers download a file
                </label>
              </div>
            </div>
            {isDigital ? (
              <div className="card-body row g-2">
                <div className="col-12">
                  <div className="form-label">
                    Downloadable File <span className="text-danger">*</span>
                  </div>
                  <ImageField name="digital_file" initial={values.digitalFile ? [values.digitalFile] : []} imagesOnly={false} access={fileAccess} buttonLabel="Choose file" />
                  <FieldNote state={state} name="digital_file" />
                </div>
                <div className="col-md-6">
                  <label htmlFor="download_limit" className="form-label">
                    Download Limit
                  </label>
                  <input id="download_limit" name="download_limit" type="number" min={0} className="form-control" placeholder="Unlimited" defaultValue={kept("download_limit", values.downloadLimit)} />
                </div>
                <div className="col-md-6">
                  <label htmlFor="download_days" className="form-label">
                    Link valid for (days after purchase)
                  </label>
                  <input id="download_days" name="download_days" type="number" min={0} className="form-control" placeholder="No expiry" defaultValue={kept("download_days", values.downloadDays)} />
                  <FieldNote state={state} name="download_days" hint="Download links stop working this many days after payment." />
                </div>
                <div className="col-md-6">
                  <label htmlFor="expiry_date" className="form-label">
                    Stop selling after
                  </label>
                  <input id="expiry_date" name="expiry_date" type="datetime-local" className={`form-control ${errors.expiry_date ? "is-invalid" : ""}`} defaultValue={kept("expiry_date", values.expiryDate)} />
                  <FieldNote state={state} name="expiry_date" hint="Optional. After this date the product is hidden from the store and set to Draft. Buyers keep their downloads." />
                </div>
              </div>
            ) : null}
          </div>

          <CustomFieldCards groups={customFields} state={state} fileAccess={fileAccess} />

          <div className="card mb-3">
            <div className="card-header card-header-dark">SEO Meta Details</div>
            <div className="card-body">
              <SeoFields
                siteName={siteName}
                siteUrl={siteUrl}
                pathPrefix="product"
                errors={errors}
                defaults={{
                  metaTitle: kept("meta_title", values.metaTitle),
                  metaKeywords: kept("meta_keywords", values.metaKeywords),
                  metaDescription: kept("meta_description", values.metaDescription),
                  focusKeyword: kept("focus_keyword", values.focusKeyword),
                  robots: kept("robots_meta", values.robots),
                  canonical: kept("canonical_url", values.canonical),
                  schema: kept("schema_markup", values.schema),
                }}
              />
            </div>
          </div>
        </div>

        <div className="col-lg-4">
          <div className="card mb-3">
            <div className="card-header card-header-dark">Publish Settings</div>
            <div className="card-body u-stack">
              <div>
                <label htmlFor="status" className="form-label">
                  Status
                </label>
                <select id="status" name="status" className="form-select" defaultValue={kept("status", values.status)} onChange={(event) => setStatus(event.target.value)}>
                  {STATUSES.map((item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="published_at" className="form-label">
                  Publish Date {status === "coming_soon" ? <span className="text-danger">(Required for Coming Soon)</span> : null}
                </label>
                <input id="published_at" name="published_at" type="datetime-local" className={`form-control ${errors.published_at ? "is-invalid" : ""}`} defaultValue={kept("published_at", values.publishedAt)} />
                <FieldNote state={state} name="published_at" hint="A future date shows the product as Coming Soon until then." />
              </div>
              <div className="d-flex gap-2">
                <SubmitButton>{editing ? "Update" : "Create"}</SubmitButton>
                <Link href="/admin/products" className="btn btn-secondary text-white">
                  Cancel
                </Link>
              </div>
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Highlights</div>
            <div className="card-body">
              {(
                [
                  ["featured", "Featured", values.featured],
                  ["hot", "Hot", values.hot],
                  ["trending", "Trending", values.trending],
                  ["recommended", "Recommended", values.recommended],
                ] as const
              ).map(([name, label, checked]) => (
                <div className="form-check" key={name}>
                  <input className="form-check-input" type="checkbox" id={name} name={name} defaultChecked={keptChecked(state, name, checked)} />
                  <label className="form-check-label" htmlFor={name}>
                    {label}
                  </label>
                </div>
              ))}
              <label htmlFor="related_products" className="form-label mt-2 small">
                Bought Together / Related Products
              </label>
              <select id="related_products" name="related_products" className="form-select form-select-sm" multiple size={Math.min(6, Math.max(3, products.length))} defaultValue={values.related}>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">URL Slug</div>
            <div className="card-body">
              <SlugField defaultValue={kept("slug", values.slug)} error={errors.slug} siteUrl={siteUrl} prefix="product/" followTitle={!editing} />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Tax & Shipping</div>
            <div className="card-body u-stack">
              <div className="form-check">
                <input className="form-check-input" type="checkbox" id="taxable" name="taxable" defaultChecked={keptChecked(state, "taxable", values.taxable)} />
                <label className="form-check-label" htmlFor="taxable">
                  Charge tax on this product
                </label>
              </div>
              <div>
                <label htmlFor="tax_rate" className="form-label small">
                  Tax Rate (%)
                </label>
                <input id="tax_rate" name="tax_rate" type="number" min={0} max={100} step="0.01" className={`form-control ${errors.tax_rate ? "is-invalid" : ""}`} placeholder="Store tax rules" defaultValue={kept("tax_rate", values.taxRate)} />
                <FieldNote state={state} name="tax_rate" hint="Leave empty to use the store's tax rules for the buyer's address." />
              </div>
              {!isDigital ? (
                <div className="form-check">
                  <input className="form-check-input" type="checkbox" id="requires_shipping" name="requires_shipping" defaultChecked={keptChecked(state, "requires_shipping", values.requiresShipping)} />
                  <label className="form-check-label" htmlFor="requires_shipping">
                    Item requires shipping
                  </label>
                </div>
              ) : null}
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Category</div>
            <div className="card-body">
              <CategoryTree type="product" initial={categories} selected={values.categories} canAdd={canAddCategory} />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Brands</div>
            <div className="card-body">
              <select name="brand" className="form-select" aria-label="Brand" defaultValue={kept("brand", values.brand)}>
                <option value="">Select a Brand</option>
                {brands.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Tags</div>
            <div className="card-body">
              <TagPicker key={`tags-${aiTags?.key ?? 0}`} type="product" selected={aiTags?.tags ?? values.tags} suggestions={tagSuggestions} onChange={(tags) => (tagsNow.current = tags)} />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Featured Image</div>
            <div className="card-body">
              <FeaturedImage initial={values.featuredImage} access={fileAccess} />
            </div>
          </div>

          <div className="card mb-3">
            <div className="card-header card-header-dark">Product Gallery</div>
            <div className="card-body">
              <ImageField name="gallery" multiple initial={values.gallery} access={fileAccess} buttonLabel="Add Images from Library" />
            </div>
          </div>
        </div>
      </div>

      {stockRow ? (
        <Modal
          title={`Stock: ${stockRow.name || values.name}`}
          onClose={() => setStockRow(null)}
          footer={
            <button type="button" className="btn btn-secondary" onClick={() => setStockRow(null)}>
              Done
            </button>
          }
        >
          <div className="small text-body-secondary">Set how many each warehouse holds. Every change is written to the inventory log.</div>
          {warehouses.length === 0 ? <div className="small">No warehouse yet: add one under Warehouse → Add Warehouse.</div> : null}
          {warehouses.map((warehouse) => (
            <div key={warehouse.id} className="d-flex align-items-center gap-2">
              <span className="flex-grow-1">{warehouse.name}</span>
              <input
                type="number"
                min={0}
                className="form-control form-control-sm"
                style={{ width: 100 }}
                aria-label={`Stock in ${warehouse.name}`}
                value={stockDraft[warehouse.id] ?? "0"}
                onChange={(event) => setStockDraft((draft) => ({ ...draft, [warehouse.id]: event.target.value }))}
              />
              <button
                type="button"
                className="btn btn-sm btn-outline-primary"
                onClick={async () => {
                  const result = await setVariantStockAction(stockRow.id!, warehouse.id, Number(stockDraft[warehouse.id] ?? 0));
                  toast(result.ok ? "success" : "error", result.message);
                  if (!result.ok) return;
                  const list = [...(stockRow.warehouses ?? []).filter((item) => item.id !== warehouse.id), { id: warehouse.id, name: warehouse.name, quantity: Number(stockDraft[warehouse.id] ?? 0) }];
                  const updated = { ...stockRow, stock: result.total, warehouses: list };
                  setStockRow(updated);
                  patchRow(stockRow.key, { stock: result.total, warehouses: list });
                }}
              >
                Save
              </button>
            </div>
          ))}
        </Modal>
      ) : null}
    </form>
  );
}
