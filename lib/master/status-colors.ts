/** Colours a status can have, as Bootstrap colour names (shown as badge colours). */
export const STATUS_COLORS = ["primary", "secondary", "success", "info", "danger", "warning"] as const;

export type StatusColor = (typeof STATUS_COLORS)[number];

/** Badge props for a status colour. Rows saved before colour names were used hold a hex code. */
export function statusBadge(color: string | undefined | null): { className: string; style?: { backgroundColor: string } } {
  const value = String(color ?? "");
  if ((STATUS_COLORS as readonly string[]).includes(value)) {
    return { className: `badge bg-${value}${value === "warning" ? " text-dark" : ""}` };
  }
  if (/^#[0-9a-fA-F]{3,8}$/.test(value)) return { className: "badge", style: { backgroundColor: value } };
  return { className: "badge bg-secondary" };
}
