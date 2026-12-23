/**
 * Turns a path written for the downloaded template into one that works on this site:
 * "about.html" → "/about", "index.html" → "/", "assets/img/a.jpg" or "img/a.jpg" → "/theme/assets/img/a.jpg".
 * Absolute addresses, anchors, mailto: and the like stay as they are.
 */
export function themeUrl(value: string): string {
  const text = value.trim();
  if (!text || /^(#|\/|[a-z][\w+.-]*:|\{)/i.test(text)) return text;
  const clean = text.replace(/^(\.\/)+/, "");
  const page = /^([\w/.-]*?)([\w-]+)\.html?((?:[?#].*)?)$/i.exec(clean);
  if (page) {
    const [, folder, name, rest] = page;
    const route = name === "index" ? folder.replace(/\/$/, "") : `${folder}${name}`;
    return `/${route}${rest}`;
  }
  return `/theme/assets/${clean.replace(/^assets\//, "")}`;
}

/** Address of a stylesheet or script listed in theme.json. */
export function themeFileUrl(file: string, version = ""): string {
  if (file.startsWith("https://")) return file;
  const url = themeUrl(file);
  return version ? `${url}?v=${encodeURIComponent(version)}` : url;
}
