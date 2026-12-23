import type { ReactNode } from "react";
import { blockDef } from "@/lib/builder/blocks";
import {
  lines,
  safeColor,
  safeImage,
  safeLink,
  textAlign,
  videoEmbed,
} from "@/lib/builder/render-utils";
import type { Block } from "@/lib/builder/types";
import { SIZES, srcSetFor } from "@/lib/media/responsive";

/**
 * How a text prop is shown. On the public site it is plain output; in the editor it becomes
 * a box you can type into. `html` props hold cleaned rich text.
 */
export type TextSlot = (props: {
  block: Block;
  prop: string;
  as: "h1" | "h2" | "h3" | "h4" | "h5" | "h6" | "p" | "div" | "span" | "strong" | "blockquote";
  className?: string;
  html?: boolean;
  style?: React.CSSProperties;
}) => ReactNode;

export const StaticText: TextSlot = ({ block, prop, as: Tag, className, html, style }) => {
  const value = String(block.props[prop] ?? "");
  if (html)
    return <Tag className={className} style={style} dangerouslySetInnerHTML={{ __html: value }} />;
  return (
    <Tag className={className} style={style}>
      {value}
    </Tag>
  );
};

const str = (block: Block, prop: string) => String(block.props[prop] ?? "");
const num = (block: Block, prop: string, fallback: number) => {
  const value = Number(block.props[prop]);
  return Number.isFinite(value) ? value : fallback;
};
const bool = (block: Block, prop: string) => block.props[prop] === true;

function Button({
  text,
  link,
  variant = "primary",
  size = "md",
  newTab = false,
  icon = "",
  full = false,
}: {
  text: string;
  link: string;
  variant?: string;
  size?: string;
  newTab?: boolean;
  icon?: string;
  full?: boolean;
}) {
  if (!text) return null;
  const href = safeLink(link) || "#";
  const sizeClass = size === "sm" ? "btn-sm" : size === "lg" ? "btn-lg" : "";
  const safeVariant = /^[a-z-]+$/.test(variant) ? variant : "primary";
  return (
    <a
      href={href}
      className={`btn btn-${safeVariant} ${sizeClass} ${full ? "w-100" : ""}`}
      {...(newTab ? { target: "_blank", rel: "noopener noreferrer" } : {})}
    >
      {text}
      {icon && /^[a-z0-9-]+$/.test(icon) ? (
        <i className={`bi bi-${icon} ms-2`} aria-hidden="true" />
      ) : null}
    </a>
  );
}

/**
 * Renders one block. `Text` decides how text props appear (static or editable);
 * `dynamic` renders blocks that need data from the website (slider, FAQ, form, posts).
 */
export function BlockView({
  block,
  Text = StaticText,
  dynamic,
  editing = false,
}: {
  block: Block;
  Text?: TextSlot;
  dynamic?: (block: Block) => ReactNode;
  /** In the editor, unfinished blocks show a hint; on the website they show nothing. */
  editing?: boolean;
}) {
  const align = textAlign(block.props.align);
  switch (block.type) {
    case "heading": {
      const level = ["h1", "h2", "h3", "h4", "h5", "h6"].includes(str(block, "level"))
        ? (str(block, "level") as "h2")
        : "h2";
      const size = num(block, "size", 0);
      return (
        <Text
          block={block}
          prop="text"
          as={level}
          className="vb-heading mb-0"
          style={{
            textAlign: align,
            fontWeight: Number(str(block, "weight")) || 700,
            ...(size ? { fontSize: `${size}px` } : {}),
          }}
        />
      );
    }
    case "text": {
      const size = num(block, "size", 0);
      return (
        <Text
          block={block}
          prop="html"
          as="div"
          html
          className="site-prose vb-text"
          style={{ textAlign: align, ...(size ? { fontSize: `${size}px` } : {}) }}
        />
      );
    }
    case "button":
      return (
        <div style={{ textAlign: align }}>
          <Button
            text={str(block, "text")}
            link={str(block, "link")}
            variant={str(block, "variant")}
            size={str(block, "size")}
            newTab={bool(block, "newTab")}
            icon={str(block, "icon")}
            full={bool(block, "fullWidth")}
          />
        </div>
      );
    case "spacer":
      return (
        <div
          style={{ height: `${Math.min(300, Math.max(5, num(block, "height", 40)))}px` }}
          aria-hidden="true"
        />
      );
    case "divider":
      return (
        <hr
          className="my-0 opacity-100"
          style={{
            borderTop: `${Math.min(10, Math.max(1, num(block, "thickness", 1)))}px ${["dashed", "dotted"].includes(str(block, "lineStyle")) ? str(block, "lineStyle") : "solid"} ${safeColor(block.props.color) || "#dee2e6"}`,
            width: `${Math.min(100, Math.max(10, num(block, "width", 100)))}%`,
            marginInline: "auto",
          }}
        />
      );
    case "image": {
      const src = safeImage(block.props.src);
      const width = Math.min(100, Math.max(10, num(block, "width", 100)));
      const picture = src ? (
        // eslint-disable-next-line @next/next/no-img-element -- media library files
        <img
          src={src}
          srcSet={srcSetFor(src)}
          sizes={SIZES.content}
          alt={str(block, "alt")}
          loading="lazy"
          decoding="async"
          className={`img-fluid ${bool(block, "rounded") ? "rounded-4" : ""} ${bool(block, "shadow") ? "shadow" : ""}`}
          style={{ width: `${width}%` }}
        />
      ) : editing ? (
        <div className="vb-placeholder">
          <i className="bi bi-image" aria-hidden="true" /> Choose an image
        </div>
      ) : null;
      if (!picture) return null;
      const link = safeLink(block.props.link);
      return (
        <figure className="mb-0" style={{ textAlign: align }}>
          {link && src ? <a href={link}>{picture}</a> : picture}
          {str(block, "caption") ? (
            <figcaption className="small text-body-secondary mt-2">
              {str(block, "caption")}
            </figcaption>
          ) : null}
        </figure>
      );
    }
    case "gallery": {
      const images = (Array.isArray(block.props.images) ? block.props.images : [])
        .map(safeImage)
        .filter(Boolean);
      const columns = Math.min(6, Math.max(1, num(block, "columns", 3)));
      if (images.length === 0) {
        if (!editing) return null;
        return (
          <div className="vb-placeholder">
            <i className="bi bi-images" aria-hidden="true" /> Choose images for the gallery
          </div>
        );
      }
      return (
        <div
          className="vb-gallery"
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gap: `${Math.min(3, Math.max(0, num(block, "gap", 1)))}rem`,
          }}
        >
          {images.map((src, index) => (
            // eslint-disable-next-line @next/next/no-img-element -- media library files
            <img
              key={src + index}
              src={src}
              srcSet={srcSetFor(src)}
              sizes="(max-width: 768px) 50vw, 33vw"
              alt=""
              loading="lazy"
              decoding="async"
              style={{
                aspectRatio: ["1/1", "4/3", "16/9", "3/4"].includes(str(block, "ratio"))
                  ? str(block, "ratio")
                  : "1/1",
              }}
            />
          ))}
        </div>
      );
    }
    case "video": {
      const embed = videoEmbed(block.props.url);
      if (!embed) {
        if (!editing) return null;
        return (
          <div className="vb-placeholder">
            <i className="bi bi-play-btn" aria-hidden="true" /> Paste a YouTube or Vimeo link
          </div>
        );
      }
      return (
        <div
          className={`ratio ratio-${["16x9", "4x3", "1x1"].includes(str(block, "ratio")) ? str(block, "ratio") : "16x9"} rounded overflow-hidden`}
        >
          <iframe
            src={embed}
            title="Video"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            loading="lazy"
          />
        </div>
      );
    }
    case "hero":
      return (
        <div
          className={`vb-hero ${bool(block, "dark") ? "is-dark" : ""}`}
          style={{ textAlign: align }}
        >
          <Text block={block} prop="title" as="h1" className="vb-hero-title" />
          <Text block={block} prop="subtitle" as="p" className="vb-hero-subtitle" />
          {str(block, "buttonText") ? (
            <div className="mt-4">
              <Button
                text={str(block, "buttonText")}
                link={str(block, "buttonLink")}
                variant={bool(block, "dark") ? "light" : "primary"}
                size="lg"
              />
            </div>
          ) : null}
        </div>
      );
    case "iconbox": {
      const icon = /^[a-z0-9-]+$/.test(str(block, "icon")) ? str(block, "icon") : "star";
      return (
        <div style={{ textAlign: align }}>
          <i
            className={`bi bi-${icon} d-inline-block mb-3`}
            style={{
              color: safeColor(block.props.iconColor) || undefined,
              fontSize: `${Math.min(96, Math.max(16, num(block, "iconSize", 40)))}px`,
              lineHeight: 1,
            }}
            aria-hidden="true"
          />
          <Text block={block} prop="title" as="h3" className="h5 fw-bold" />
          <Text block={block} prop="text" as="p" className="text-body-secondary mb-0" />
        </div>
      );
    }
    case "card": {
      const image = safeImage(block.props.image);
      return (
        <div className="card h-100 vb-card">
          {/* eslint-disable-next-line @next/next/no-img-element -- media library files */}
          {image ? <img src={image} srcSet={srcSetFor(image)} sizes={SIZES.card} alt="" className="card-img-top" loading="lazy" decoding="async" /> : null}
          <div className="card-body d-flex flex-column">
            <Text block={block} prop="title" as="h3" className="h5 card-title" />
            <Text block={block} prop="text" as="p" className="card-text text-body-secondary" />
            {str(block, "buttonText") ? (
              <div className="mt-auto">
                <Button
                  text={str(block, "buttonText")}
                  link={str(block, "buttonLink")}
                  variant="outline-primary"
                  size="sm"
                />
              </div>
            ) : null}
          </div>
        </div>
      );
    }
    case "testimonial": {
      const photo = safeImage(block.props.photo);
      return (
        <figure className="vb-testimonial mb-0" style={{ textAlign: align }}>
          <i className="bi bi-quote fs-1 text-primary opacity-50" aria-hidden="true" />
          <Text block={block} prop="quote" as="blockquote" className="fs-5 fst-italic mb-3" />
          <figcaption className="d-inline-flex align-items-center gap-2">
            {photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- media library files
              <img
                src={photo}
                alt=""
                className="rounded-circle"
                width={48}
                height={48}
                style={{ objectFit: "cover" }}
              />
            ) : null}
            <span className="text-start">
              <Text block={block} prop="name" as="strong" className="d-block" />
              <Text block={block} prop="role" as="span" className="small text-body-secondary" />
            </span>
          </figcaption>
        </figure>
      );
    }
    case "pricing":
      return (
        <div
          className={`card h-100 text-center vb-pricing ${bool(block, "highlight") ? "is-highlight" : ""}`}
        >
          <div className="card-body d-flex flex-column">
            <Text
              block={block}
              prop="plan"
              as="h3"
              className="h6 text-uppercase text-body-secondary"
            />
            <div className="my-3">
              <Text block={block} prop="price" as="span" className="display-6 fw-bold" />
              <span className="text-body-secondary">{str(block, "period")}</span>
            </div>
            <ul className="list-unstyled mb-4">
              {lines(block.props.features).map((feature, index) => (
                <li key={index} className="py-1">
                  <i className="bi bi-check2 text-success me-1" aria-hidden="true" />
                  {feature}
                </li>
              ))}
            </ul>
            <div className="mt-auto">
              <Button
                text={str(block, "buttonText")}
                link={str(block, "buttonLink")}
                variant={bool(block, "highlight") ? "primary" : "outline-primary"}
                full
              />
            </div>
          </div>
        </div>
      );
    case "counter":
      return (
        <div style={{ textAlign: align }}>
          <Text
            block={block}
            prop="value"
            as="div"
            className="display-5 fw-bold"
            style={{ color: safeColor(block.props.color) || undefined }}
          />
          <Text block={block} prop="label" as="div" className="text-body-secondary" />
        </div>
      );
    case "list": {
      const icon = /^[a-z0-9-]+$/.test(str(block, "icon"))
        ? str(block, "icon")
        : "check-circle-fill";
      return (
        <ul className="list-unstyled mb-0 vb-list">
          {lines(block.props.items).map((item, index) => (
            <li key={index} className="d-flex gap-2 py-1">
              <i
                className={`bi bi-${icon}`}
                style={{ color: safeColor(block.props.iconColor) || undefined }}
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      );
    }
    case "accordion":
      return (
        <div className="site-faq">
          {lines(block.props.items).map((line, index) => {
            const [question, ...answer] = line.split("|");
            return (
              <details key={index} className="site-faq-item" open={index === 0}>
                <summary>{question}</summary>
                <div className="site-prose">
                  <p>{answer.join("|")}</p>
                </div>
              </details>
            );
          })}
        </div>
      );
    case "html":
      return <div className="vb-html" dangerouslySetInnerHTML={{ __html: str(block, "code") }} />;
    default: {
      const rendered = dynamic?.(block);
      if (rendered !== undefined) return <>{rendered}</>;
      const def = blockDef(block.type);
      if (!editing) return null;
      return (
        <div className="vb-placeholder">
          <i className={`bi bi-${def?.icon ?? "question-square"}`} aria-hidden="true" />{" "}
          {def?.label ?? block.type}
        </div>
      );
    }
  }
}
