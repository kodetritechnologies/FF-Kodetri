import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // A safe base for every page: no plugins, no <base> tricks, framed only by this site.
  // Scripts are not restricted here because themes and the page editor load their own.
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'" },
  // Browsers remember to use HTTPS only (production behind HTTPS).
  ...(process.env.NODE_ENV === "production" && (process.env.APP_URL ?? "").startsWith("https://")
    ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]
    : []),
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
  },
  serverExternalPackages: ["mongoose", "ioredis", "bcryptjs", "sharp", "esbuild"],
  outputFileTracingIncludes: {
    "/*": [
      "./themes/**/*",
      "./public/vendor/coreui/coreui.min.css",
      "./public/vendor/bootstrap-icons/bootstrap-icons.min.css",
      "./public/site/site.css",
    ],
  },
  experimental: {
    // Uploads pass through proxy.ts, which buffers the body; the default (10 MB) would cut
    // larger uploads short. One upload request may carry several files.
    proxyClientMaxBodySize: "64mb",
    // Forms that send an image through a Server Action (default limit is 1 MB).
    serverActions: { bodySizeLimit: "12mb" },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Third-party libraries change only with an update of this app.
      { source: "/vendor/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=2592000, stale-while-revalidate=86400" }] },
      // Website scripts and styles: kept a day, refreshed in the background after that.
      { source: "/site/:file(site\\.css|popup\\.js|recaptcha\\.js|theme-runtime\\.js|track\\.js)", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
};

export default nextConfig;
