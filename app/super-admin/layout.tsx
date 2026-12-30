import type { Metadata } from "next";
import "../admin-styles";
import { AdminThemeRoot } from "@/components/admin/theme-root";
import { platformIconsMetadata } from "@/lib/site/favicon";

export const metadata: Metadata = {
  icons: platformIconsMetadata(),
};

export default function SuperAdminRootLayout({ children }: { children: React.ReactNode }) {
  return <AdminThemeRoot>{children}</AdminThemeRoot>;
}
