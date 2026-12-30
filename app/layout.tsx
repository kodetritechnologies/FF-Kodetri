import type { Metadata } from "next";
import { platformIconsMetadata } from "@/lib/site/favicon";

export const metadata: Metadata = {
  title: { default: "Standalone", template: "%s · Standalone" },
  description: "Single-website builder",
  icons: platformIconsMetadata(),
};

/**
 * No styles are bundled here: the admin panel and the setup screen import CoreUI themselves,
 * and the public website loads either the active theme's files or the built-in styles.
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
