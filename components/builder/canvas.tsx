"use client";

import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import {
  blockDef,
  createBlock,
  createSection,
  createThemeSection,
  sectionWithWidths,
  TEMPLATES,
  LAYOUTS,
} from "@/lib/builder/blocks";
import { boxCss, rowAlign, safeImage, sectionCss } from "@/lib/builder/render-utils";
import {
  duplicateBlock,
  duplicateSection,
  findBlock,
  insertBlock,
  insertSection,
  moveBlock,
  moveBlockBy,
  moveSection,
  moveSectionBy,
  removeBlock,
  removeSection,
} from "@/lib/builder/tree";
import type { Block, Column, Device, Section } from "@/lib/builder/types";
import { themeSectionFile } from "@/lib/theme/types";
import { BlockView, StaticText } from "./block-view";
import { useBuilder, type DragPayload } from "./context";
import { EditableText } from "./inline-text";
import { ThemeSectionView } from "./theme-section";
import { ThemeFrame } from "@/components/site/theme-frame";
import { defaultThemeProps } from "@/lib/theme/defaults";
import type { ThemeSectionDef } from "@/lib/theme/types";

const FRAME_WIDTH: Record<Device, string> = { desktop: "100%", tablet: "768px", mobile: "390px" };
const TARGET_WIDTH: Record<Device, number> = { desktop: 1440, tablet: 768, mobile: 390 };
const DEVICE_LABEL: Record<Device, string> = {
  desktop: "desktop",
  tablet: "tablet",
  mobile: "mobile",
};

/** Shows website blocks (slider, FAQ, form, posts) as recognisable previews in the editor. */
function DynamicPreview({ block }: { block: Block }) {
  const { data } = useBuilder();
  const slug = String(block.props.slug ?? "");
  if (block.type === "slider") {
    const slider = data.sliders.find((item) => item.slug === slug);
    if (!slider)
      return (
        <div className="vb-placeholder">
          <i className="bi bi-collection-play" aria-hidden="true" /> Choose a slider in the
          Properties panel
        </div>
      );
    return (
      <div
        className="vb-dynamic"
        style={slider.image ? { backgroundImage: `url("${safeImage(slider.image)}")` } : undefined}
      >
        <span>
          <i className="bi bi-collection-play me-1" aria-hidden="true" /> Slider: {slider.name}
        </span>
      </div>
    );
  }
  if (block.type === "faq") {
    const faq = data.faqs.find((item) => item.slug === slug);
    if (!faq)
      return (
        <div className="vb-placeholder">
          <i className="bi bi-patch-question" aria-hidden="true" /> Choose an FAQ in the Properties
          panel
        </div>
      );
    return (
      <div className="site-faq">
        {block.props.showTitle !== false ? <h2 className="h4 mb-3">{faq.title}</h2> : null}
        <details className="site-faq-item" open>
          <summary>
            {faq.count} question(s) from “{faq.title}”
          </summary>
          <div className="site-prose">
            <p>The answers show here on the website.</p>
          </div>
        </details>
      </div>
    );
  }
  if (block.type === "form") {
    const form = data.forms.find((item) => item.slug === slug);
    if (!form)
      return (
        <div className="vb-placeholder">
          <i className="bi bi-ui-checks" aria-hidden="true" /> Choose a form in the Properties panel
        </div>
      );
    return (
      <div className="card card-body vb-fake-form" aria-hidden="true">
        <div className="fw-semibold mb-2">
          <i className="bi bi-ui-checks me-1" aria-hidden="true" /> Form: {form.name}
        </div>
        <div className="small text-body-secondary">
          {form.fields} field(s). The form shows here on the website.
        </div>
      </div>
    );
  }
  if (block.type === "contact") {
    return (
      <div className="card card-body vb-fake-form" aria-hidden="true">
        <div className="row g-2">
          <div className="col-6">
            <div className="form-control">Name</div>
          </div>
          <div className="col-6">
            <div className="form-control">Email</div>
          </div>
          <div className="col-12">
            <div className="form-control" style={{ height: 80 }}>
              Message
            </div>
          </div>
        </div>
        <div className="mt-2">
          <span className="btn btn-primary disabled">Send Message</span>
        </div>
      </div>
    );
  }
  if (block.type === "products") {
    const count = Math.min(24, Math.max(1, Number(block.props.count) || 4));
    const columns = Math.min(4, Math.max(2, Number(block.props.columns) || 4));
    return (
      <div className="row g-3">
        {Array.from({ length: Math.min(count, columns) }, (_, index) => (
          <div key={index} className={`col-${12 / columns}`}>
            <div className="card h-100">
              <div className="vb-fake-image" />
              <div className="card-body small text-body-secondary">
                Product {index + 1}
                {block.props.category ? ` · ${String(block.props.category)}` : ""}
              </div>
            </div>
          </div>
        ))}
        {count > columns ? <div className="col-12 small text-body-secondary text-center">… {count} products in all</div> : null}
      </div>
    );
  }
  if (block.type === "blogs") {
    const count = Math.min(12, Math.max(1, Number(block.props.count) || 3));
    return (
      <div className="row g-3">
        {Array.from({ length: Math.min(count, 3) }, (_, index) => (
          <div key={index} className="col-md-4">
            <div className="card h-100">
              <div className="vb-fake-image" />
              <div className="card-body small text-body-secondary">
                Latest blog post {index + 1}
              </div>
            </div>
          </div>
        ))}
        {count > 3 ? (
          <div className="col-12 small text-body-secondary text-center">… and {count - 3} more</div>
        ) : null}
      </div>
    );
  }
  return undefined;
}

function ToolButton({
  icon,
  label,
  onClick,
  danger = false,
}: {
  icon: string;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      className={danger ? "is-danger" : undefined}
      title={label}
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      <i className={`bi bi-${icon}`} aria-hidden="true" />
    </button>
  );
}

function HiddenBadge({ hidden }: { hidden: boolean }) {
  return hidden ? (
    <span className="vb-hidden-badge">
      <i className="bi bi-eye-slash me-1" aria-hidden="true" />
      Hidden on this device
    </span>
  ) : null;
}

/** Index in a column where a dragged block would land, from the pointer position. */
function dropIndex(event: DragEvent<HTMLElement>, container: HTMLElement): number {
  const children = [...container.querySelectorAll<HTMLElement>(":scope > .vb-block-wrap")];
  for (let index = 0; index < children.length; index++) {
    const rect = children[index].getBoundingClientRect();
    if (event.clientY < rect.top + rect.height / 2) return index;
  }
  return children.length;
}

function makeSection(payload: DragPayload, themeSections: ThemeSectionDef[]): Section | null {
  if (payload.kind === "new-section") {
    if (payload.theme) {
      const def = themeSections.find((item) => item.type === payload.theme);
      return def ? createThemeSection(def.type, defaultThemeProps(def.fields)) : null;
    }
    if (payload.template)
      return TEMPLATES.find((item) => item.name === payload.template)?.make() ?? null;
    return sectionWithWidths(payload.widths ?? [12]);
  }
  if (payload.kind === "new-block") {
    const section = createSection(1);
    section.columns[0].blocks.push(createBlock(payload.type));
    return section;
  }
  return null;
}

function SectionDrop({ index, children }: { index: number; children?: ReactNode }) {
  const { drag, sections, commit, select, setDrag, data } = useBuilder();
  const [over, setOver] = useState(false);
  const accepts = drag && drag.kind !== "move-block";
  return (
    <div
      className={`vb-section-drop ${accepts ? "is-ready" : ""} ${over ? "is-over" : ""}`}
      onDragOver={(event) => {
        if (!accepts) return;
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        if (!drag) return;
        if (drag.kind === "move-section") commit(moveSection(sections, drag.id, index));
        else {
          const section = makeSection(drag, data.theme?.sections ?? []);
          if (section) {
            commit(insertSection(sections, index, section));
            select({ kind: "section", id: section.id });
          }
        }
        setDrag(null);
      }}
    >
      {children}
    </div>
  );
}

function CanvasBlock({ block, column }: { block: Block; column: Column }) {
  const { selection, select, preview, sections, commit, device, setDrag } = useBuilder();
  const selected = selection?.kind === "block" && selection.id === block.id;
  const def = blockDef(block.type);
  const hidden = block.style.hideOn.includes(device);
  if (preview && hidden) return null;

  return (
    <div
      className={`vb-block-wrap ${selected ? "is-selected" : ""} ${hidden ? "is-hidden" : ""}`}
      data-block-id={block.id}
      onClick={(event) => {
        if (preview) return;
        event.stopPropagation();
        select({ kind: "block", id: block.id });
      }}
    >
      {!preview ? (
        <div className="vb-toolbar vb-toolbar-block" onClick={(event) => event.stopPropagation()}>
          <span
            className="vb-handle"
            draggable
            title="Drag to move"
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", block.id);
              setDrag({ kind: "move-block", id: block.id });
            }}
            onDragEnd={() => setDrag(null)}
          >
            <i className="bi bi-grip-vertical" aria-hidden="true" /> {def?.label ?? block.type}
          </span>
          <ToolButton
            icon="arrow-up"
            label="Move up"
            onClick={() => commit(moveBlockBy(sections, block.id, -1))}
          />
          <ToolButton
            icon="arrow-down"
            label="Move down"
            onClick={() => commit(moveBlockBy(sections, block.id, 1))}
          />
          <ToolButton
            icon="copy"
            label="Duplicate"
            onClick={() => {
              const result = duplicateBlock(sections, block.id);
              commit(result.sections);
              if (result.newId) select({ kind: "block", id: result.newId });
            }}
          />
          <ToolButton
            icon="layout-three-columns"
            label="Select column"
            onClick={() => select({ kind: "column", id: column.id })}
          />
          <ToolButton
            icon="trash"
            label="Delete"
            danger
            onClick={() => {
              commit(removeBlock(sections, block.id));
              select(null);
            }}
          />
        </div>
      ) : null}
      <HiddenBadge hidden={hidden && !preview} />
      <div className="vb-block" style={boxCss(block.style)}>
        <BlockView
          block={block}
          Text={preview ? StaticText : EditableText}
          dynamic={(item) => <DynamicPreview block={item} />}
          editing={!preview}
        />
      </div>
    </div>
  );
}

function CanvasColumn({ column, section }: { column: Column; section: Section }) {
  const { selection, select, preview, drag, sections, commit, device, setDrag } = useBuilder();
  const [dropAt, setDropAt] = useState<number | null>(null);
  const selected = selection?.kind === "column" && selection.id === column.id;
  const width = column.width[device];
  const hidden = column.style.hideOn.includes(device);
  if (preview && hidden) return null;
  const acceptsBlock = drag && (drag.kind === "new-block" || drag.kind === "move-block");

  return (
    <div
      className={`vb-column ${selected ? "is-selected" : ""} ${hidden ? "is-hidden" : ""}`}
      style={{
        flex: `0 0 ${(width / 12) * 100}%`,
        maxWidth: `${(width / 12) * 100}%`,
        paddingInline: `${section.gap / 2}rem`,
        justifyContent:
          column.align === "center" ? "center" : column.align === "end" ? "flex-end" : "flex-start",
      }}
      onClick={(event) => {
        if (preview) return;
        event.stopPropagation();
        select({ kind: "column", id: column.id });
      }}
    >
      <HiddenBadge hidden={hidden && !preview} />
      <div
        className={`vb-column-inner ${column.blocks.length === 0 && !preview ? "is-empty" : ""}`}
        style={boxCss(column.style)}
        onDragOver={(event) => {
          if (!acceptsBlock) return;
          event.preventDefault();
          event.stopPropagation();
          setDropAt(dropIndex(event, event.currentTarget));
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node)) setDropAt(null);
        }}
        onDrop={(event) => {
          event.preventDefault();
          event.stopPropagation();
          const index = dropIndex(event, event.currentTarget);
          setDropAt(null);
          if (!drag) return;
          if (drag.kind === "new-block") {
            const block = createBlock(drag.type);
            commit(insertBlock(sections, column.id, index, block));
            select({ kind: "block", id: block.id });
          } else if (drag.kind === "move-block" && findBlock(sections, drag.id)) {
            commit(moveBlock(sections, drag.id, column.id, index));
          }
          setDrag(null);
        }}
      >
        {column.blocks.map((block, index) => (
          <div key={block.id} className="vb-block-slot">
            {dropAt === index ? <div className="vb-drop-line" /> : null}
            <CanvasBlock block={block} column={column} />
          </div>
        ))}
        {dropAt === column.blocks.length ? <div className="vb-drop-line" /> : null}
        {column.blocks.length === 0 && !preview ? (
          <div className="vb-empty-column">
            <i className="bi bi-plus-circle" aria-hidden="true" />
            <span>Drag a block here, or select this column and click a block on the left</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function CanvasSection({ section }: { section: Section }) {
  const { selection, select, preview, sections, commit, device, setDrag, data } = useBuilder();
  const selected = selection?.kind === "section" && selection.id === section.id;
  const hidden = section.style.hideOn.includes(device);
  if (preview && hidden) return null;
  const themeDef = section.theme
    ? data.theme?.sections.find((item) => item.type === section.theme!.type)
    : null;

  return (
    <section
      className={`vb-section-edit ${selected ? "is-selected" : ""} ${hidden ? "is-hidden" : ""} ${section.shared ? "is-shared" : ""}`}
      style={sectionCss(section)}
      onClick={(event) => {
        if (preview) return;
        event.stopPropagation();
        select({ kind: "section", id: section.id });
      }}
    >
      {!preview ? (
        <div className="vb-toolbar vb-toolbar-section" onClick={(event) => event.stopPropagation()}>
          <span
            className="vb-handle"
            draggable
            title="Drag to move"
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", section.id);
              setDrag({ kind: "move-section", id: section.id });
            }}
            onDragEnd={() => setDrag(null)}
          >
            <i className="bi bi-grip-vertical" aria-hidden="true" />
            <span>{section.theme ? (themeDef?.name ?? "Theme section") : "Section"}</span>
            {section.theme ? (
              <code
                className="vb-file-badge vb-file-badge-dark"
                title={`Theme file: sections/${themeSectionFile(section.theme.type, themeDef?.file)}`}
              >
                {themeSectionFile(section.theme.type, themeDef?.file)}
              </code>
            ) : null}
            {section.shared ? (
              <span className="vb-shared-tag" title="Shared section: changes show on every page that uses it">
                <i className="bi bi-link-45deg" aria-hidden="true" /> {section.shared.name}
              </span>
            ) : null}
          </span>
          <ToolButton
            icon="arrow-up"
            label="Move section up"
            onClick={() => commit(moveSectionBy(sections, section.id, -1))}
          />
          <ToolButton
            icon="arrow-down"
            label="Move section down"
            onClick={() => commit(moveSectionBy(sections, section.id, 1))}
          />
          <ToolButton
            icon="copy"
            label="Duplicate section"
            onClick={() => {
              const result = duplicateSection(sections, section.id);
              commit(result.sections);
              if (result.newId) select({ kind: "section", id: result.newId });
            }}
          />
          <ToolButton
            icon="sliders"
            label="Section settings"
            onClick={() => select({ kind: "section", id: section.id })}
          />
          <ToolButton
            icon="trash"
            label="Delete section"
            danger
            onClick={() => {
              commit(removeSection(sections, section.id));
              select(null);
            }}
          />
        </div>
      ) : null}
      <HiddenBadge hidden={hidden && !preview} />
      {section.theme ? (
        <ThemeSectionView section={section} />
      ) : (
        <div className={section.layout === "full" ? "vb-container-full" : "vb-container"}>
          <div
            className="vb-row"
            style={{
              alignItems: rowAlign(section.verticalAlign),
              rowGap: `${section.gap}rem`,
              marginInline: `-${section.gap / 2}rem`,
            }}
          >
            {section.columns.map((column) => (
              <CanvasColumn key={column.id} column={column} section={section} />
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

function EmptyPage() {
  const { sections, commit, select, data } = useBuilder();
  const add = (section: Section) => {
    commit(insertSection(sections, 0, section));
    select({ kind: "section", id: section.id });
  };
  return (
    <div className="vb-empty-page">
      <i className="bi bi-magic" aria-hidden="true" />
      <h2 className="h4">Start designing your page</h2>
      <p className="text-body-secondary">
        {data.theme
          ? "Pick a section from the theme, or a layout. You can also drag from the left."
          : "Pick a layout or a ready-made section. You can also drag blocks from the left."}
      </p>
      {data.theme ? (
        <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
          {data.theme.sections.slice(0, 8).map((def) => (
            <button
              key={def.type}
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => add(createThemeSection(def.type, defaultThemeProps(def.fields)))}
            >
              <i className={`bi bi-${def.icon} me-1`} aria-hidden="true" /> {def.name}
            </button>
          ))}
        </div>
      ) : null}
      <div className="d-flex flex-wrap justify-content-center gap-2 mb-3">
        {LAYOUTS.slice(0, 4).map((layout) => (
          <button
            key={layout.label}
            type="button"
            className="btn btn-outline-primary btn-sm"
            onClick={() => add(sectionWithWidths(layout.widths))}
          >
            {layout.label}
          </button>
        ))}
      </div>
      <div className="d-flex flex-wrap justify-content-center gap-2">
        {TEMPLATES.map((template) => (
          <button
            key={template.name}
            type="button"
            className="btn btn-light border btn-sm"
            onClick={() => add(template.make())}
          >
            <i className={`bi bi-${template.icon} me-1`} aria-hidden="true" /> {template.name}
          </button>
        ))}
      </div>
    </div>
  );
}

/** The page as it is being designed, at the width of the chosen device. */
/**
 * Fixed and sticky parts of a theme (a sticky header, a chat button) would cover the page while
 * editing, so on the canvas they sit in the normal flow — while hidden fixed overlays (off-canvas
 * mobile drawers, search popups, preloaders, floating cursors) are hidden instead of taking space.
 */
function useUnstickTheme(
  frame: React.RefObject<HTMLDivElement | null>,
  active: boolean,
  device: Device,
) {
  useEffect(() => {
    const root = frame.current;
    if (!active || !root) return;
    const touched = new Map<HTMLElement, { display: string; position: string; inset: string }>();

    const fix = () => {
      root.querySelectorAll<HTMLElement>(".vb-theme *").forEach((element) => {
        if (element.closest(".vb-toolbar") || touched.has(element)) return;
        const cs = getComputedStyle(element);
        if (cs.display === "none") return;
        if (cs.position !== "fixed" && cs.position !== "sticky") return;

        touched.set(element, {
          display: element.style.display,
          position: element.style.position,
          inset: element.style.inset,
        });

        const isHiddenOverlay =
          cs.position === "fixed" &&
          (cs.visibility === "hidden" ||
            cs.opacity === "0" ||
            cs.pointerEvents === "none" ||
            parseFloat(cs.width) === 0 ||
            parseFloat(cs.height) === 0 ||
            element.matches(
              ".th-menu-wrapper, .sidemenu-wrapper, .popup-search-box, .preloader, .cursor-follower, .slider-drag-cursor, .scroll-top",
            ));

        if (isHiddenOverlay) {
          element.style.display = "none";
        } else {
          element.style.position = "relative";
          element.style.inset = "auto";
        }
      });
    };

    fix();
    const observer = new MutationObserver(fix);
    observer.observe(root, { childList: true, subtree: true });
    const link = document.querySelector<HTMLLinkElement>('link[href="/theme/editor.css"]');
    link?.addEventListener("load", fix);
    const timers = [300, 1200, 3000].map((delay) => window.setTimeout(fix, delay));

    return () => {
      observer.disconnect();
      link?.removeEventListener("load", fix);
      timers.forEach((timer) => window.clearTimeout(timer));
      touched.forEach((prev, element) => {
        element.style.display = prev.display;
        element.style.position = prev.position;
        element.style.inset = prev.inset;
      });
    };
  }, [frame, active, device]);
}

function useAvailableWidth(ref: React.RefObject<HTMLDivElement | null>): number {
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const cs = getComputedStyle(el);
      const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
      setWidth(Math.max(0, el.clientWidth - (Number.isFinite(pad) ? pad : 0)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

export function Canvas() {
  const { sections, device, preview, select, data } = useBuilder();
  const scrollRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  useUnstickTheme(frameRef, Boolean(data.theme), device);
  const availableWidth = useAvailableWidth(scrollRef);
  const targetWidth = TARGET_WIDTH[device];
  const frameStyle =
    availableWidth > 0 && availableWidth < targetWidth
      ? { width: `${targetWidth}px`, maxWidth: "none", zoom: availableWidth / targetWidth }
      : { width: FRAME_WIDTH[device] };

  const inner = (
    <>
      {sections.length === 0 ? (
        <SectionDrop index={0}>
          <EmptyPage />
        </SectionDrop>
      ) : null}
      {sections.map((section, index) => (
        <div key={section.id}>
          {!preview ? <SectionDrop index={index} /> : null}
          <CanvasSection section={section} />
        </div>
      ))}
      {sections.length > 0 && !preview ? <SectionDrop index={sections.length} /> : null}
    </>
  );
  return (
    <div
      ref={scrollRef}
      className="vb-canvas-scroll"
      onClick={() => select(null)}
      // Links and forms on the canvas must not leave the editor (and lose unsaved work).
      onClickCapture={(event) => {
        if ((event.target as HTMLElement).closest("a")) event.preventDefault();
      }}
      onSubmitCapture={(event) => event.preventDefault()}
    >
      <div
        ref={frameRef}
        className={`vb-frame is-${device} ${preview ? "is-preview" : ""}`}
        style={frameStyle}
        aria-label={`Page preview at ${DEVICE_LABEL[device]} width`}
      >
        <div className="site vb-site">
          {data.theme ? (
            <div className="vb-theme vb-theme-frame">
              <ThemeFrame nodes={data.theme.frame} contentClassName="vb-theme-content">
                {inner}
              </ThemeFrame>
            </div>
          ) : (
            inner
          )}
        </div>
      </div>
    </div>
  );
}
