import type { Metadata } from "next";
import "../admin-styles";
import { AdminThemeRoot } from "@/components/admin/theme-root";
import { resolveSiteIconMetadata } from "@/lib/site/favicon";

export async function generateMetadata(): Promise<Metadata> {
  return {
    icons: await resolveSiteIconMetadata("admin"),
  };
}

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <AdminThemeRoot>{children}</AdminThemeRoot>;
}
