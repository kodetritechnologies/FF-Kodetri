/** A Bootstrap Icons glyph, e.g. <Icon name="pencil" />. Decorative unless a label is given. */
export function Icon({ name, className = "", label }: { name: string; className?: string; label?: string }) {
  return (
    <i
      className={`bi bi-${name} ${className}`.trim()}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? "img" : undefined}
    />
  );
}

/** A CoreUI line icon from the sprite, used in the sidebar and header: <CuiIcon name="cil-speedometer" />. */
export function CuiIcon({ name, className = "icon" }: { name: string; className?: string }) {
  return (
    <svg className={className} aria-hidden="true">
      <use href={`/vendor/coreui/free.svg#${name}`} />
    </svg>
  );
}
