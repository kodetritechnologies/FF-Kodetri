"use client";

import { RichText } from "@/components/admin/rich-text";
import {
  BANNER_DEFAULTS,
  BANNER_TYPES,
  BLOG_SOURCES,
  CATEGORY_SOURCES,
  FAQ_SOURCES,
  MODULE_DISPLAYS,
  PRICE_FILTERS,
  PRODUCT_SOURCES,
  type BannerType,
  type Section,
} from "@/lib/mobile-app/widgets";
import { Choice, ColorField, Field, ImagePick, LinkPick, MultiPick, Range, SelectInput, TextInput, Toggle, type Content, type Patch, type PickedImage } from "./controls";
import type { EditorData } from "./editor-data";

type Link = { link_type: string; link: { value: string; label: string } | null };
type BannerItem = Link & { image: PickedImage | null };
type Banner = { type: BannerType; layout: string; config: Record<string, number | boolean>; items: BannerItem[] };

const n = (value: unknown, fallback: number) => (typeof value === "number" ? value : Number(value ?? fallback) || fallback);
const s = (value: unknown) => (typeof value === "string" ? value : "");
const blankItem = (): BannerItem => ({ link_type: "", link: null, image: null });

/** The settings form of one section. Every change is applied at once, so the preview follows along. */
export function WidgetForm({ section, patch, data, problems }: { section: Section; patch: Patch; data: EditorData; problems: string[] }) {
  const c = section.content_json as Content;
  const set = (key: string) => (value: unknown) => patch({ [key]: value });
  switch (section.type) {
    case "spacer":
      return <Range label="Height (px)" value={n(c.height, 20)} min={0} max={200} onChange={set("height")} />;
    case "divider":
      return (
        <>
          <ColorField label="Color" value={s(c.color)} onChange={set("color")} />
          <Range label="Thickness (px)" value={n(c.thickness, 1)} min={1} max={20} onChange={set("thickness")} />
          <Range label="Indent (px)" value={n(c.indent, 0)} min={0} max={100} onChange={set("indent")} />
          <Range label="Gap (px)" value={n(c.gap, 0)} min={0} max={100} onChange={set("gap")} />
        </>
      );
    case "text_block":
      return (
        <>
          <Field label="Text">
            <textarea className="form-control" rows={3} value={s(c.text)} maxLength={2000} onChange={(event) => patch({ text: event.target.value })} />
          </Field>
          <Range label="Font Size (px)" value={n(c.size, 16)} min={8} max={72} onChange={set("size")} />
          <div className="row">
            <div className="col-md-3">
              <Field label="Font Weight">
                <Choice label="Font Weight" value={s(c.weight) || "normal"} onChange={set("weight")} options={[{ value: "normal", label: "", icon: "type" }, { value: "bold", label: "", icon: "type-bold" }]} />
              </Field>
            </div>
            <div className="col-md-5">
              <Field label="Alignment">
                <Choice label="Alignment" value={s(c.alignment) || "left"} onChange={set("alignment")} options={[{ value: "left", label: "", icon: "text-left" }, { value: "center", label: "", icon: "text-center" }, { value: "right", label: "", icon: "text-right" }]} />
              </Field>
            </div>
            <div className="col-md-4">
              <ColorField label="Color" value={s(c.color)} onChange={set("color")} />
            </div>
          </div>
          <div className="form-text">Leave the colour empty to use the app&apos;s text colour (it follows light and dark mode).</div>
        </>
      );
    case "rich_text":
      return (
        <Field label="HTML Content">
          <RichText defaultValue={s(c.html_content)} onChange={set("html_content")} ariaLabel="HTML Content" />
        </Field>
      );
    case "search":
      return (
        <>
          <TextInput label="Name" value={s(c.name)} onChange={set("name")} hint="For your own reference." />
          <TextInput label="Placeholder" value={s(c.placeholder)} onChange={set("placeholder")} placeholder="Search products..." />
        </>
      );
    case "slider":
      return (
        <>
          <SelectInput label="Slider" value={s(c.slider_id)} empty={data.options.sliders.length ? "Select Slider" : "No sliders yet: add one under CMS › Slider"} options={data.options.sliders} onChange={set("slider_id")} />
          <Toggle label="Full Screen" checked={c.full_screen === true} onChange={(value) => patch({ full_screen: value, height: value ? null : n(c.height, 200) || 200 })} />
          {c.full_screen ? null : <Range label="Height (px)" value={n(c.height, 200)} min={80} max={600} onChange={set("height")} />}
        </>
      );
    case "banner":
      return <BannerForm c={c} patch={patch} data={data} problems={problems} />;
    case "blog":
      return (
        <>
          <TextInput label="Heading" value={s(c.heading)} onChange={set("heading")} placeholder="From our blog" />
          <SelectInput label="Blog type" value={s(c.blog_type)} options={Object.entries(BLOG_SOURCES).map(([value, label]) => ({ value, label }))} onChange={set("blog_type")} />
          {c.blog_type === "blog_category" ? <MultiPick label="Blog categories" value={(c.category_ids as string[]) ?? []} options={data.options.blogCategories} onChange={set("category_ids")} emptyText="No blog categories yet." /> : null}
          <Range label="Number of blogs" value={n(c.no_of_blog, 6)} min={1} max={30} unit="" onChange={set("no_of_blog")} />
          <Field label="View">
            <Choice label="View" value={s(c.view) || "horizontal"} onChange={set("view")} options={{ horizontal: "Horizontal cards", list: "List" }} />
          </Field>
        </>
      );
    case "icon_button": {
      const columns = (c.columns as Array<Link & { link_text: string; image: PickedImage | null }>) ?? [];
      const count = n(c.no_of_columns, 4);
      const setColumn = (index: number, changes: Record<string, unknown>) => patch({ columns: columns.map((column, i) => (i === index ? { ...column, ...changes } : column)) });
      return (
        <>
          <SelectInput
            label="Number of columns"
            value={String(count)}
            options={[1, 2, 3, 4, 5].map((value) => ({ value: String(value), label: String(value) }))}
            onChange={(value) => {
              const wanted = Number(value);
              patch({ no_of_columns: wanted, columns: Array.from({ length: wanted }, (_, index) => columns[index] ?? { link_text: "", link_type: "", link: null, image: null }) });
            }}
          />
          {columns.slice(0, count).map((column, index) => (
            <div key={index} className={`mab-item mb-2 ${problems.some((line) => line.startsWith(`Icon Button ${index + 1}:`)) ? "has-error" : ""}`}>
              <div className="fw-semibold small mb-2">Icon Button {index + 1}</div>
              <div className="row g-2">
                <div className="col-md-6">
                  <TextInput label="Link Text *" value={column.link_text} placeholder="Enter button text" maxLength={40} onChange={(value) => setColumn(index, { link_text: value })} />
                </div>
                <div className="col-md-6">
                  <ImagePick label="Icon" value={column.image} access={data.fileAccess} onChange={(value) => setColumn(index, { image: value })} />
                </div>
              </div>
              <LinkPick value={column} data={data} onChange={(link) => setColumn(index, link)} />
            </div>
          ))}
        </>
      );
    }
    case "trust_badges": {
      const cards = (c.cards as Array<{ image: PickedImage | null; heading: string; text: string; footer: string }>) ?? [];
      const setCard = (index: number, changes: Record<string, unknown>) => patch({ cards: cards.map((card, i) => (i === index ? { ...card, ...changes } : card)) });
      return (
        <>
          <div className="row g-2">
            <div className="col-md-4">
              <TextInput label="Eyebrow" value={s(c.eyebrow)} onChange={set("eyebrow")} placeholder="WHY CHOOSE US" />
            </div>
            <div className="col-md-8">
              <TextInput label="Title" value={s(c.title)} onChange={set("title")} />
            </div>
          </div>
          <TextInput label="Subtitle" value={s(c.subtitle)} onChange={set("subtitle")} maxLength={300} />
          <SelectInput label="Columns" value={String(n(c.no_of_columns, 2))} options={[1, 2, 3, 4].map((value) => ({ value: String(value), label: String(value) }))} onChange={(value) => patch({ no_of_columns: Number(value) })} />
          {cards.map((card, index) => (
            <div key={index} className="mab-item mb-2">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="badge text-bg-secondary">Card {index + 1}</span>
                <button type="button" className="btn btn-sm btn-link text-danger" disabled={cards.length === 1} title={cards.length === 1 ? "A Trust section needs at least one card. Remove the whole widget instead." : "Remove card"} onClick={() => patch({ cards: cards.filter((_, i) => i !== index) })}>
                  <i className="bi bi-trash" aria-hidden="true" /> Remove
                </button>
              </div>
              <div className="row g-2">
                <div className="col-md-4">
                  <ImagePick label="Image" value={card.image} access={data.fileAccess} onChange={(value) => setCard(index, { image: value })} />
                </div>
                <div className="col-md-8">
                  <TextInput label="Heading" value={card.heading} onChange={(value) => setCard(index, { heading: value })} maxLength={80} />
                  <Field label="Text">
                    <textarea className="form-control" rows={2} value={card.text} maxLength={300} onChange={(event) => setCard(index, { text: event.target.value })} />
                  </Field>
                  <TextInput label="Footer" value={card.footer} onChange={(value) => setCard(index, { footer: value })} maxLength={80} />
                </div>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-sm btn-outline-primary" disabled={cards.length >= 12} onClick={() => patch({ cards: [...cards, { image: null, heading: "", text: "", footer: "" }] })}>
            <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add card
          </button>
        </>
      );
    }
    case "categories":
      return (
        <>
          <div className="row g-2">
            <div className="col-md-6">
              <TextInput label="Heading" value={s(c.heading)} onChange={set("heading")} />
            </div>
            <div className="col-md-6">
              <TextInput label="Subheading" value={s(c.subheading)} onChange={set("subheading")} />
            </div>
          </div>
          <Field label="Category type">
            <Choice label="Category type" value={s(c.category_type) || "parent_category"} onChange={set("category_type")} options={CATEGORY_SOURCES} />
          </Field>
          {c.category_type === "children" ? <SelectInput label="Parent category" value={s(c.parent)} empty="Select category" options={data.options.parentCategories} onChange={set("parent")} /> : null}
          {c.category_type === "specific_category" ? <MultiPick label="Categories" value={(c.category_ids as string[]) ?? []} options={data.options.productCategories} onChange={set("category_ids")} emptyText="No product categories yet." /> : null}
          <Field label="View">
            <Choice label="View" value={s(c.view) || "grid"} onChange={set("view")} options={[{ value: "grid", label: "Grid", icon: "grid" }, { value: "list", label: "List", icon: "list-ul" }]} />
          </Field>
          {c.view === "list" ? (
            <div className="row g-2">
              <div className="col-md-6">
                <Range label="No. of items" value={n(c.no_of_items, 6)} min={1} max={50} unit="" onChange={set("no_of_items")} />
              </div>
              <div className="col-md-6">
                <Field label="List view type">
                  <Choice label="List view type" value={s(c.list_view_type) || "horizontal"} onChange={set("list_view_type")} options={{ horizontal: "Horizontal", vertical: "Vertical" }} />
                </Field>
              </div>
            </div>
          ) : (
            <div className="row g-2">
              <div className="col-md-6">
                <Range label="No. of rows" value={n(c.rows, 2)} min={1} max={10} unit="" onChange={set("rows")} />
              </div>
              <div className="col-md-6">
                <Range label="No. of columns" value={n(c.columns, 4)} min={1} max={6} unit="" onChange={set("columns")} />
              </div>
            </div>
          )}
          <Toggle label="Show category images" checked={c.show_image !== false} onChange={set("show_image")} />
        </>
      );
    case "products":
      return (
        <>
          <div className="row g-2">
            <div className="col-md-6">
              <TextInput label="Heading" value={s(c.heading)} onChange={set("heading")} placeholder="New arrivals" />
            </div>
            <div className="col-md-6">
              <TextInput label="Subheading" value={s(c.subheading)} onChange={set("subheading")} />
            </div>
          </div>
          <div className="row g-2">
            <div className="col-md-8">
              <SelectInput label="Product type" value={s(c.category_type)} options={Object.entries(PRODUCT_SOURCES).map(([value, label]) => ({ value, label }))} onChange={set("category_type")} />
            </div>
            <div className="col-md-4">
              <TextInput label="Number of products" type="number" value={n(c.count, 8)} onChange={(value) => patch({ count: Number(value) || 1 })} />
            </div>
          </div>
          {c.category_type === "parent_category" ? <SelectInput label="Category" value={s(c.parent)} empty="Select Category" options={data.options.productCategories} onChange={set("parent")} hint="Products of its sub-categories are included." /> : null}
          {c.category_type === "specific_category" ? <MultiPick label="Categories" value={(c.category_ids as string[]) ?? []} options={data.options.productCategories} onChange={set("category_ids")} emptyText="No categories found." /> : null}
          <Field label="View">
            <Choice label="View" value={s(c.view) || "grid"} onChange={set("view")} options={[{ value: "grid", label: "Grid", icon: "grid" }, { value: "list", label: "List", icon: "list-ul" }]} />
          </Field>
          {c.view === "list" ? (
            <Field label="List view type">
              <Choice label="List view type" value={s(c.list_view_type) || "horizontal"} onChange={set("list_view_type")} options={{ horizontal: "Horizontal", vertical: "Vertical" }} />
            </Field>
          ) : (
            <div className="row g-2">
              <div className="col-md-4">
                <Range label="Columns" value={n(c.columns, 2)} min={1} max={4} unit="" onChange={set("columns")} />
              </div>
              <div className="col-md-4">
                <Range label="Aspect ratio" value={n(c.aspect_ratio, 0.68)} min={0.3} max={2} step={0.01} unit="" onChange={set("aspect_ratio")} />
              </div>
              <div className="col-md-4">
                <Range label="Spacing (px)" value={n(c.spacing, 10)} min={0} max={40} onChange={set("spacing")} />
              </div>
            </div>
          )}
          <Toggle label="Infinite scroll (load more while scrolling)" checked={c.infinite_scroll === true} onChange={set("infinite_scroll")} />
          <Toggle label='Show "View all"' checked={c.show_view_all !== false} onChange={set("show_view_all")} />
        </>
      );
    case "price_filter": {
      const kind = s(c.filter_type) || "below";
      const points = (c.price_points as number[]) ?? [];
      const labels = kind === "range" ? ["Minimum price", "Maximum price"] : kind === "below" ? ["Below price"] : points.map((_, index) => `Price point ${index + 1}`);
      return (
        <>
          <TextInput label="Heading" value={s(c.heading)} onChange={set("heading")} placeholder="Shop by price" />
          <SelectInput label="Filter type" value={kind} options={Object.entries(PRICE_FILTERS).map(([value, label]) => ({ value, label }))} onChange={(value) => patch({ filter_type: value, price_points: value === "multiple" ? [1000, 5000, 10000] : value === "range" ? [0, 1000] : [500] })} />
          {labels.map((label, index) => (
            <div className="input-group mb-2" key={index}>
              <span className="input-group-text small" style={{ minWidth: 130 }}>
                {label}
              </span>
              <input type="number" min={0} className="form-control" placeholder="Enter price" value={points[index] ?? ""} onChange={(event) => patch({ price_points: Object.assign([...points], { [index]: Number(event.target.value) }) })} />
              {kind === "multiple" ? (
                <button type="button" className="btn btn-outline-danger" aria-label="Remove price point" disabled={points.length <= 1} onClick={() => patch({ price_points: points.filter((_, i) => i !== index) })}>
                  <i className="bi bi-trash" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ))}
          {kind === "multiple" ? (
            <button type="button" className="btn btn-sm btn-outline-primary mb-3" disabled={points.length >= 8} onClick={() => patch({ price_points: [...points, (points.at(-1) ?? 0) + 1000] })}>
              <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add price point
            </button>
          ) : null}
          <Toggle label="Show slider" checked={c.show_slider === true} onChange={set("show_slider")} />
          <div className="form-text">Prices are in the store currency. They are sorted when saved.</div>
        </>
      );
    }
    case "faq":
      return (
        <>
          <SelectInput label="FAQ type" value={s(c.faq_type)} options={Object.entries(FAQ_SOURCES).map(([value, label]) => ({ value, label }))} onChange={set("faq_type")} />
          {c.faq_type === "specific_faq" ? (
            <SelectInput
              label="Select FAQ"
              value={(c.faq_id as { value: string } | null)?.value ?? ""}
              empty={data.options.faqs.length ? "Select FAQ" : "No FAQs available"}
              options={data.options.faqs}
              onChange={(slug) => patch({ faq_id: slug ? { value: slug, label: data.options.faqs.find((item) => item.value === slug)?.label ?? slug } : null })}
            />
          ) : (
            <Range label="Number of FAQs" value={n(c.no_of_faqs, 5)} min={1} max={50} unit="" onChange={set("no_of_faqs")} />
          )}
          <Toggle label="Show title" checked={c.show_title !== false} onChange={(value) => patch({ show_title: value, title: value ? s(c.title) : "" })} />
          {c.show_title !== false ? <TextInput label="Title" value={s(c.title)} onChange={set("title")} placeholder="Frequently asked questions" /> : null}
        </>
      );
    case "formbuilder":
      return (
        <>
          <SelectInput
            label="Form"
            value={(c.form_id as { value: string } | null)?.value ?? ""}
            empty={data.options.forms.length ? "Choose a form..." : "No forms available"}
            options={data.options.forms}
            onChange={(slug) => patch({ form_id: slug ? { value: slug, label: data.options.forms.find((item) => item.value === slug)?.label ?? slug } : null })}
          />
          <TextInput label="Title" value={s(c.title)} onChange={set("title")} placeholder="Optional" />
        </>
      );
    case "modulebuilder":
      return (
        <>
          <SelectInput
            label="Module"
            value={(c.module_id as { value: string } | null)?.value ?? ""}
            empty={data.options.modules.length ? "Choose a module..." : "No modules available"}
            options={data.options.modules}
            onChange={(slug) => patch({ module_id: slug ? { value: slug, label: data.options.modules.find((item) => item.value === slug)?.label ?? slug } : null })}
          />
          <Field label="Display type">
            <Choice label="Display type" value={s(c.display_type) || "card"} onChange={set("display_type")} options={MODULE_DISPLAYS} />
          </Field>
          {c.display_type === "list" ? (
            <Field label="List type">
              <Choice label="List type" value={s(c.list_type) || "vertical"} onChange={set("list_type")} options={{ vertical: "Vertical", horizontal: "Horizontal" }} />
            </Field>
          ) : (
            <Range label="Columns" value={n(c.columns, 2)} min={1} max={4} unit="" onChange={set("columns")} />
          )}
          <Range label="Item count" value={n(c.item_count, 10)} min={1} max={50} unit="" onChange={set("item_count")} />
          <Toggle label="Show title" checked={c.show_title !== false} onChange={(value) => patch({ show_title: value, title: value ? s(c.title) : "" })} />
          {c.show_title !== false ? <TextInput label="Title" value={s(c.title)} onChange={set("title")} /> : null}
        </>
      );
  }
}

/** The two-pane banner designer: type and settings on the left, items on the right. */
function BannerForm({ c, patch, data, problems }: { c: Content; patch: Patch; data: EditorData; problems: string[] }) {
  const banner = ((c.banners as Banner[]) ?? [])[0] ?? null;
  const setBanner = (next: Banner) => patch({ banners: [next] });
  const chooseType = (type: BannerType) => {
    const spec = BANNER_TYPES[type];
    const kept = (banner?.items ?? []).slice(0, spec.max);
    while (kept.length < spec.min) kept.push(blankItem());
    setBanner({ type, layout: Object.keys(spec.layouts)[0], config: { ...BANNER_DEFAULTS[type] }, items: kept });
  };
  const spec = banner ? BANNER_TYPES[banner.type] : null;
  const config = banner?.config ?? {};
  const setConfig = (key: string) => (value: number | boolean) => banner && setBanner({ ...banner, config: { ...config, [key]: value } });
  const setItem = (index: number, changes: Partial<BannerItem>) => banner && setBanner({ ...banner, items: banner.items.map((item, i) => (i === index ? { ...item, ...changes } : item)) });
  return (
    <div className="row g-4">
      <div className="col-lg-4 border-end">
        <div className="form-label small fw-semibold">Banner type</div>
        <div className="d-grid gap-2 mb-3">
          {(Object.keys(BANNER_TYPES) as BannerType[]).map((type) => (
            <button key={type} type="button" className={`mab-type-card ${banner?.type === type ? "active" : ""}`} onClick={() => chooseType(type)} aria-pressed={banner?.type === type}>
              <div className="fw-semibold small">
                <i className={`bi bi-${BANNER_TYPES[type].icon} me-2 mab-accent`} aria-hidden="true" />
                {BANNER_TYPES[type].label}
              </div>
              <div className="small text-body-secondary">{BANNER_TYPES[type].help}</div>
            </button>
          ))}
        </div>
        {banner && spec ? (
          <>
            <SelectInput label="Layout" value={banner.layout} options={Object.entries(spec.layouts).map(([value, label]) => ({ value, label: label as string }))} onChange={(layout) => setBanner({ ...banner, layout, config: banner.type === "grid" ? { ...config, columns: { two_column: 2, three_column: 3, four_column: 4 }[layout] ?? 2 } : config })} />
            <Range label="Border radius" value={n(config.border_radius, 12)} min={0} max={60} onChange={setConfig("border_radius")} />
            {banner.type === "carousel" || banner.type === "single" ? <Range label="Height" value={n(config.height, 200)} min={60} max={600} onChange={setConfig("height")} /> : null}
            {banner.type === "carousel" ? (
              <>
                <Toggle label="Auto Play" checked={config.auto_play !== false} onChange={setConfig("auto_play")} />
                {config.auto_play !== false ? <Range label="Auto Play Interval (ms)" value={n(config.auto_play_interval, 3000)} min={1000} max={20000} step={500} unit="" onChange={setConfig("auto_play_interval")} /> : null}
                <Toggle label="Show Indicators" checked={config.show_indicators !== false} onChange={setConfig("show_indicators")} />
              </>
            ) : null}
            {banner.type === "horizontal_scroll" ? (
              <>
                <Range label="Card Width (share of screen)" value={n(config.card_width, 0.85)} min={0.3} max={1} step={0.05} unit="" onChange={setConfig("card_width")} />
                <Range label="Card Height" value={n(config.card_height, 180)} min={60} max={600} onChange={setConfig("card_height")} />
                <Range label="Peek Amount" value={n(config.peek_amount, 20)} min={0} max={120} onChange={setConfig("peek_amount")} />
                <Range label="Spacing" value={n(config.spacing, 12)} min={0} max={60} onChange={setConfig("spacing")} />
              </>
            ) : null}
            {banner.type === "grid" ? (
              <>
                <Range label="Columns" value={n(config.columns, 2)} min={1} max={4} unit="" onChange={setConfig("columns")} />
                <Range label="Aspect Ratio" value={n(config.aspect_ratio, 1.3)} min={0.3} max={4} step={0.1} unit="" onChange={setConfig("aspect_ratio")} />
                <Range label="Spacing" value={n(config.spacing, 10)} min={0} max={60} onChange={setConfig("spacing")} />
              </>
            ) : null}
            {banner.type === "stacked_cards" ? (
              <>
                <Range label="Visible Cards" value={n(config.visible_cards, 2)} min={1} max={4} unit="" onChange={setConfig("visible_cards")} />
                <Range label="Overlap Offset" value={n(config.overlap_offset, 24)} min={0} max={80} onChange={setConfig("overlap_offset")} />
                <Range label="Card Height" value={n(config.card_height, 200)} min={80} max={600} onChange={setConfig("card_height")} />
              </>
            ) : null}
          </>
        ) : (
          <p className="small text-body-secondary">Please select banner type.</p>
        )}
      </div>
      <div className="col-lg-8">
        {banner && spec ? (
          <>
            <div className="d-flex justify-content-between align-items-center mb-2">
              <div className="fw-semibold">Banner items</div>
              <div className="small text-body-secondary" data-testid="banner-items-help">
                Recommended: {spec.recommended} items (Min: {spec.min}, Max: {spec.max})
              </div>
            </div>
            {banner.items.map((item, index) => (
              <div key={index} className={`mab-item mb-2 ${problems.some((line) => line.startsWith(`Item ${index + 1}:`)) ? "has-error" : ""}`} data-testid="banner-item">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="badge text-bg-secondary">{index + 1}</span>
                  <button type="button" className="btn btn-sm btn-link text-danger" disabled={banner.items.length <= spec.min} title={banner.items.length <= spec.min ? `Minimum ${spec.min} item(s) required for ${spec.label} banner type` : "Remove item"} onClick={() => setBanner({ ...banner, items: banner.items.filter((_, i) => i !== index) })}>
                    <i className="bi bi-trash" aria-hidden="true" /> Remove
                  </button>
                </div>
                <div className="row g-2">
                  <div className="col-md-4">
                    <ImagePick label="Image" value={item.image} access={data.fileAccess} onChange={(image) => setItem(index, { image })} />
                  </div>
                  <div className="col-md-8">
                    <LinkPick value={item} data={data} onChange={(link) => setItem(index, link)} />
                  </div>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-sm btn-outline-primary" disabled={banner.items.length >= spec.max} title={banner.items.length >= spec.max ? `Maximum ${spec.max} items allowed for ${spec.label} banner type` : undefined} onClick={() => setBanner({ ...banner, items: [...banner.items, blankItem()] })}>
              <i className="bi bi-plus-lg me-1" aria-hidden="true" /> Add item
            </button>
          </>
        ) : (
          <div className="text-center text-body-secondary py-5">
            <i className="bi bi-card-image fs-1 d-block mb-2" aria-hidden="true" />
            Choose a banner type to add its items.
          </div>
        )}
      </div>
    </div>
  );
}
