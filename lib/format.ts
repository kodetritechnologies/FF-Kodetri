/** "13 Oct 2026, 16:52" in the site's timezone. */
export function formatDateTime(value: Date | string | null | undefined, timeZone = "UTC"): string {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("en-GB", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone,
    }).format(new Date(value));
  } catch {
    return new Date(value).toISOString();
  }
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** "Just now", "5 mins ago", "3 days ago" — as used on the list screens. */
export function timeAgo(value: Date | string | null | undefined, now: number): string {
  if (!value) return "Unknown";
  const seconds = Math.max(0, Math.floor((now - new Date(value).getTime()) / 1000));
  if (seconds < 60) return "Just now";
  const steps: Array<[number, string]> = [
    [60, "min"],
    [60, "hour"],
    [24, "day"],
    [30, "month"],
    [12, "year"],
  ];
  let amount = seconds;
  let unit = "sec";
  for (const [size, name] of steps) {
    if (amount < size) break;
    amount = Math.floor(amount / size);
    unit = name;
  }
  if (unit === "sec") return "Just now";
  return `${amount} ${unit}${amount === 1 ? "" : "s"} ago`;
}

/** "Oct 13, 2026" in the site's timezone. */
export function formatDate(value: Date | string | null | undefined, timeZone = "UTC"): string {
  if (!value) return "—";
  try {
    return new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone }).format(new Date(value));
  } catch {
    return new Date(value).toISOString().slice(0, 10);
  }
}
