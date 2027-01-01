import { headers } from "next/headers";
import Link from "next/link";
import { VyapaarSectionRenderer } from "@/components/vyapaar/vyapaar-sections";
import { BlockView } from "@/components/builder/block-view";
import {
  columnClasses,
  rowAlign,
  safeClassName,
  sectionCss,
  boxCss,
  visibilityClasses,
} from "@/lib/builder/render-utils";
import type { Block, Section } from "@/lib/builder/types";
import { getSlider, listPublicBlogs } from "@/lib/site/content";
import { resolveActiveTheme } from "@/lib/theme/loader";
import { renderThemeSectionGroupNodes } from "@/lib/theme/render";
import { BuiltinScope } from "./builtin-scope";
import { ThemeFrame } from "./theme-frame";
import { BlogCards } from "./blog-cards";
import { ContactForm } from "./contact-form";
import { SiteForm } from "./site-form";
import { FaqList } from "./content";
import { SiteSlider } from "./slider";
import { ProductGrid } from "@/components/store/product-grid";

/** Blocks that need website data, rendered on the server. */
async function DynamicBlock({ block, now }: { block: Block; now: Date }) {
  const slug = String(block.props.slug ?? "");
  if (block.type === "slider") {
    const slider = slug ? await getSlider(slug) : null;
    return slider ? <SiteSlider slides={slider.slides} view={slider.view} /> : null;
  }
  if (block.type === "faq")
    return slug ? <FaqList slug={slug} showTitle={block.props.showTitle !== false} /> : null;
  if (block.type === "contact") return <ContactForm type={String(block.props.type || "General")} />;
  if (block.type === "form") return slug ? <SiteForm slug={slug.toLowerCase()} /> : null;
  if (block.type === "products")
    return (
      <ProductGrid
        now={now}
        options={{ limit: Number(block.props.count), columns: Number(block.props.columns), category: String(block.props.category ?? ""), flag: String(block.props.flag ?? ""), sort: String(block.props.sort ?? "newest"), onSale: block.props.onSale === true, showButton: block.props.showButton !== false }}
      />
    );
  if (block.type === "blogs") {
    const count = Math.min(12, Math.max(1, Number(block.props.count) || 3));
    const listing = await listPublicBlogs(now, { limit: count });
    if (listing.items.length === 0) return null;
    return (
      <>
        <BlogCards items={listing.items} />
        {block.props.showButton !== false ? (
          <div className="text-center mt-4">
            <Link href="/blog" className="btn btn-outline-primary">
              View all posts
            </Link>
          </div>
        ) : null}
      </>
    );
  }
  return null;
}

/** A contiguous run of active theme sections rendered through a single cache lookup. */
async function ThemeSectionGroup({
  sections,
  now,
  contactSubject,
}: {
  sections: Section[];
  now: Date;
  contactSubject?: string;
}) {
  const theme = await resolveActiveTheme();
  if (!theme) return null;
  if (theme.info.id === "kodetri-portfolio") {
    const path = (await headers()).get("x-site-path") ?? "/";
    return <VyapaarSectionRenderer sections={sections} path={path} contactSubject={contactSubject} />;
  }
  const items = sections
    .filter((section) => Boolean(section.theme))
    .map((section) => ({
      type: section.theme!.type,
      props: (section.theme!.props ?? {}) as Record<string, unknown>,
      className: [
        visibilityClasses(section.style.hideOn),
        safeClassName(section.style.className),
      ]
        .filter(Boolean)
        .join(" "),
    }));
  if (items.length === 0) return null;
  const nodes = await renderThemeSectionGroupNodes(theme, items, { now });
  return (
    <ThemeFrame
      nodes={nodes}
      renderForm={(slug, key, submitClass) => (
        <SiteForm key={key} slug={slug} submitClass={submitClass} />
      )}
    >
      {null}
    </ThemeFrame>
  );
}

/** A section built from the editor's own blocks. */
function BuiltinSection({ section, now }: { section: Section; now: Date }) {
  return (
    <section
      className={`vb-section ${visibilityClasses(section.style.hideOn)} ${safeClassName(section.style.className)}`}
      style={sectionCss(section)}
    >
      <div className={section.layout === "full" ? "container-fluid" : "container"}>
        <div
          className="row"
          style={{
            alignItems: rowAlign(section.verticalAlign),
            rowGap: `${section.gap}rem`,
            marginInline: `-${section.gap / 2}rem`,
          }}
        >
          {section.columns.map((column) => (
            <div
              key={column.id}
              className={`${columnClasses(column)} ${visibilityClasses(column.style.hideOn)} ${safeClassName(column.style.className)}`}
              style={{
                paddingInline: `${section.gap / 2}rem`,
                display: "flex",
                flexDirection: "column",
                justifyContent:
                  column.align === "center"
                    ? "center"
                    : column.align === "end"
                      ? "flex-end"
                      : "flex-start",
              }}
            >
              <div style={boxCss(column.style)}>
                {column.blocks.map((block) => (
                  <div
                    key={block.id}
                    className={`vb-block ${visibilityClasses(block.style.hideOn)} ${safeClassName(block.style.className)}`}
                    style={boxCss(block.style)}
                  >
                    <BlockView
                      block={block}
                      dynamic={(item) => <DynamicBlock block={item} now={now} />}
                    />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** A page designed in the visual editor, as shown on the public site. */
export function PageLayout({
  sections,
  now,
  contactSubject,
}: {
  sections: Section[];
  now: Date;
  contactSubject?: string;
}) {
  // Theme sections are shown exactly as the theme wrote them. Runs of built-in sections in
  // between are grouped, so on a theme website they get the built-in styles (BuiltinScope).
  const groups: Array<{ theme: boolean; sections: Section[] }> = [];
  for (const section of sections) {
    const last = groups[groups.length - 1];
    if (last && last.theme === Boolean(section.theme)) last.sections.push(section);
    else groups.push({ theme: Boolean(section.theme), sections: [section] });
  }
  return (
    <>
      {groups.map((group) =>
        group.theme ? (
          <ThemeSectionGroup
            key={group.sections[0].id}
            sections={group.sections}
            now={now}
            contactSubject={contactSubject}
          />
        ) : (
          <BuiltinScope key={group.sections[0].id}>
            <div className="vb-page">
              {group.sections.map((section) => (
                <BuiltinSection key={section.id} section={section} now={now} />
              ))}
            </div>
          </BuiltinScope>
        ),
      )}
    </>
  );
}
