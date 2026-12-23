/** A small user-agent reader: device type, browser with major version, operating system. */
export interface Agent {
  device: "desktop" | "mobile" | "tablet";
  browser: string;
  browserVersion: string;
  os: string;
}

const BOT = /bot|crawl|spider|slurp|mediapartners|facebookexternalhit|embedly|quora link|whatsapp|telegram|discord|preview|headless|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|curl|wget|python|httpx|axios|node-fetch|undici|go-http|java\/|okhttp|libwww|scrapy|phantomjs|puppeteer|playwright|selenium/i;

export const isBot = (ua: string) => !ua || BOT.test(ua);

function version(ua: string, pattern: RegExp): string {
  return ua.match(pattern)?.[1]?.split(".")[0] ?? "";
}

export function readAgent(ua: string): Agent {
  const tablet = /ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua);
  const mobile = !tablet && /mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua);
  let browser = "Other";
  let browserVersion = "";
  if (/edg\//i.test(ua)) [browser, browserVersion] = ["Edge", version(ua, /edg\/([\d.]+)/i)];
  else if (/opr\/|opera/i.test(ua)) [browser, browserVersion] = ["Opera", version(ua, /(?:opr|opera)\/([\d.]+)/i)];
  else if (/samsungbrowser/i.test(ua)) [browser, browserVersion] = ["Samsung Internet", version(ua, /samsungbrowser\/([\d.]+)/i)];
  else if (/firefox|fxios/i.test(ua)) [browser, browserVersion] = ["Firefox", version(ua, /(?:firefox|fxios)\/([\d.]+)/i)];
  else if (/chrome|crios/i.test(ua)) [browser, browserVersion] = ["Chrome", version(ua, /(?:chrome|crios)\/([\d.]+)/i)];
  else if (/safari/i.test(ua)) [browser, browserVersion] = ["Safari", version(ua, /version\/([\d.]+)/i)];
  let os = "Other";
  if (/windows nt/i.test(ua)) os = "Windows";
  else if (/iphone|ipad|ipod/i.test(ua)) os = `iOS ${version(ua, /os (\d+)[_\d]* like mac/i)}`.trim();
  else if (/android/i.test(ua)) os = `Android ${version(ua, /android ([\d.]+)/i)}`.trim();
  else if (/mac os x/i.test(ua)) os = "macOS";
  else if (/cros/i.test(ua)) os = "ChromeOS";
  else if (/linux/i.test(ua)) os = "Linux";
  return { device: tablet ? "tablet" : mobile ? "mobile" : "desktop", browser, browserVersion, os };
}

const SEARCH = /(^|\.)(google|bing|yahoo|duckduckgo|yandex|baidu|ecosia)\./i;
const SOCIAL = /(^|\.)(facebook|fb|instagram|twitter|x|t|linkedin|lnkd|youtube|pinterest|tiktok|reddit|whatsapp)\.(com|co|in|me)$/i;

/** Where a visit came from: ad click ids, utm_source, the referring site, or direct. */
export function trafficSource(query: URLSearchParams, referrerHost: string, ownHost: string): string {
  if (query.get("gclid")) return "google_ads";
  if (query.get("fbclid")) return "facebook_ads";
  const utm = (query.get("utm_source") ?? "").toLowerCase().replace(/[^\w.-]/g, "").slice(0, 40);
  if (utm) return utm;
  if (!referrerHost || referrerHost === ownHost) return "direct";
  const search = referrerHost.match(SEARCH);
  if (search) return `organic_${search[2].toLowerCase()}`;
  const social = referrerHost.match(SOCIAL);
  if (social) return `social_${social[2].toLowerCase().replace(/^(fb)$/, "facebook").replace(/^(t|x)$/, "twitter").replace("lnkd", "linkedin")}`;
  return "referral";
}
